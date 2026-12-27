import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as os from "node:os";
import * as path from "node:path";
import { performance } from "node:perf_hooks";
import { Worker } from "node:worker_threads";

import type { Device } from "@stationeers-ic/ic10";
import { Items } from "@stationeers-ic/ic10";

import { t } from "../i18n";
import { applyDevicePluginCommands, createDevicePluginSnapshot } from "./device-plugin-commands";
import { devicePluginFacadeFactory } from "./device-plugin-facade";
import type { DevicePluginCommand } from "./device-plugin-protocol";
import { assertSafeDevicePluginSource } from "./device-plugin-security";
import { runDevicePluginWorker } from "./device-plugin-worker";

export interface DevicePluginHostOptions {
  workspaceTrusted?: () => boolean;
  clock?: () => number;
  sharedPluginDirectory?: (environmentDirectory: string) => string;
}

interface LoadedDevicePlugin {
  bindingId: number;
  device: Device;
  source: string;
  path: string;
}

class DevicePluginError extends Error {}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export class DevicePluginHost {
  private readonly workspaceTrusted: () => boolean;
  private readonly clock: () => number;
  private readonly sharedPluginDirectory: (environmentDirectory: string) => string;
  private bindings: LoadedDevicePlugin[] = [];
  private previousNow: number | undefined;
  private tickIndex = 0;
  private activeTick: Promise<void> | null = null;
  private disposed = false;
  private worker: Worker | null = null;
  private requestId = 0;
  private bindingId = 0;
  private pending = new Map<
    number,
    { resolve: (value: any) => void; reject: (error: Error) => void; timer: NodeJS.Timeout }
  >();

  constructor(options: DevicePluginHostOptions = {}) {
    this.workspaceTrusted = options.workspaceTrusted ?? (() => false);
    this.clock = options.clock ?? (() => performance.now());
    this.sharedPluginDirectory =
      options.sharedPluginDirectory ?? (() => path.resolve(os.homedir(), ".ic10", "plugins"));
  }

  async load(devices: Iterable<Device>, environmentDirectory: string): Promise<void> {
    await this.dispose();
    this.disposed = false;
    this.previousNow = undefined;
    this.tickIndex = 0;

    const configuredDevices = Array.from(devices).filter((device) => device.plugins.length > 0);
    if (configuredDevices.length === 0) return;
    if (!this.workspaceTrusted()) throw new DevicePluginError(t("pluginWorkspaceTrust"));

    const require = createRequire(path.join(path.resolve(environmentDirectory), "package.json"));
    this.startWorker();
    const itemHashes = Object.fromEntries(Array.from(Items, ([hash, name]) => [name, hash]));
    let loadedCount = 0;
    try {
      for (const device of configuredDevices) {
        for (const source of device.plugins) {
          const absolutePath = this.resolvePluginPath(device.id, source, environmentDirectory);
          let code: string;
          try {
            if (!fs.existsSync(absolutePath) || !fs.statSync(absolutePath).isFile()) {
              throw new DevicePluginError(t("pluginNotFound", { id: device.id, file: source }));
            }
            code = fs.readFileSync(absolutePath, "utf8");
            assertSafeDevicePluginSource(code, source);
          } catch (error) {
            if (error instanceof DevicePluginError) throw error;
            throw new DevicePluginError(
              t("pluginLoadFailed", { id: device.id, file: source, message: message(error) }),
            );
          }

          const binding = { bindingId: ++this.bindingId, device, source, path: absolutePath };
          try {
            await this.request(
              "load",
              {
                reset: loadedCount === 0,
                itemHashes,
                bindings: [{ bindingId: binding.bindingId, source: code, path: require.resolve(absolutePath) }],
              },
              2_000,
            );
          } catch (error) {
            throw new DevicePluginError(
              t("pluginLoadFailed", { id: device.id, file: source, message: message(error) }),
            );
          }
          this.bindings.push(binding);
          loadedCount++;
        }
      }
    } catch (error) {
      await this.dispose();
      throw error;
    }
  }

  async tick(): Promise<void> {
    if (this.disposed || this.bindings.length === 0) return;
    const activeTick = this.runTick();
    this.activeTick = activeTick;
    try {
      await activeTick;
    } finally {
      if (this.activeTick === activeTick) this.activeTick = null;
    }
  }

  private async runTick(): Promise<void> {
    const now = this.clock();
    const deltaMs = this.previousNow === undefined ? 0 : Math.max(0, now - this.previousNow);
    this.previousNow = now;
    const tick = this.tickIndex++;

    for (const binding of this.bindings) {
      if (this.disposed) return;
      try {
        const commands = await this.request<DevicePluginCommand[]>(
          "tick",
          {
            bindingId: binding.bindingId,
            device: createDevicePluginSnapshot(binding.device),
            now,
            deltaMs,
            tick,
          },
          1_000,
        );
        applyDevicePluginCommands(binding.device, commands);
      } catch (error) {
        throw new Error(
          t("pluginTickFailed", { id: binding.device.id, file: binding.source, message: message(error) }),
          { cause: error },
        );
      }
    }
  }

  async dispose(): Promise<void> {
    if (this.disposed) {
      await this.activeTick?.catch(() => {});
      return;
    }
    this.disposed = true;
    await this.activeTick?.catch(() => {});

    let firstError: unknown;
    if (this.worker) {
      try {
        await this.request("dispose", {}, 500);
      } catch (error) {
        firstError = error;
      }
      const worker = this.worker;
      this.worker = null;
      await worker.terminate();
    }
    this.bindings.splice(0);
    if (firstError) throw firstError;
  }

  private startWorker(): void {
    const worker = new Worker(`(${runDevicePluginWorker.toString()})();`, {
      eval: true,
      workerData: { facadeSource: devicePluginFacadeFactory.toString() },
      resourceLimits: { maxOldGenerationSizeMb: 64, maxYoungGenerationSizeMb: 16, stackSizeMb: 4 },
    });
    this.worker = worker;
    worker.on("message", (response: any) => {
      const pending = this.pending.get(response.requestId);
      if (!pending) return;
      this.pending.delete(response.requestId);
      clearTimeout(pending.timer);
      if (response.ok) pending.resolve(response.result);
      else pending.reject(new Error(response.error ?? "Device plugin worker failed"));
    });
    worker.on("error", (error) => this.rejectPending(error instanceof Error ? error : new Error(String(error))));
    worker.on("exit", (code) => {
      if (!this.disposed && code !== 0) this.rejectPending(new Error(`Device plugin worker exited with code ${code}`));
    });
  }

  private request<T>(type: string, payload: unknown, timeoutMs: number): Promise<T> {
    const worker = this.worker;
    if (!worker) return Promise.reject(new Error("Device plugin worker is not running"));
    const requestId = ++this.requestId;
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(requestId);
        void this.worker?.terminate();
        reject(new Error(`Device plugin ${type} timed out after ${timeoutMs} ms`));
      }, timeoutMs);
      this.pending.set(requestId, { resolve, reject, timer });
      worker.postMessage({ requestId, type, payload });
    });
  }

  private rejectPending(error: Error): void {
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timer);
      pending.reject(error);
    }
    this.pending.clear();
  }

  private resolvePluginPath(deviceId: number, source: string, environmentDirectory: string): string {
    const normalizedSource = source.replaceAll("\\", "/");
    if (source.trim() === "" || path.extname(source).toLowerCase() !== ".cjs") {
      throw new DevicePluginError(t("pluginInvalidPath", { id: deviceId, file: source }));
    }

    if (path.isAbsolute(normalizedSource) || path.win32.isAbsolute(normalizedSource)) {
      const sharedRoot = path.resolve(this.sharedPluginDirectory(environmentDirectory));
      const absolutePath = path.resolve(normalizedSource);
      const relative = path.relative(sharedRoot, absolutePath);
      if (relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
        throw new DevicePluginError(t("pluginInvalidPath", { id: deviceId, file: source }));
      }
      return absolutePath;
    }

    const root = path.resolve(environmentDirectory);
    const absolutePath = path.resolve(root, normalizedSource);
    const relative = path.relative(root, absolutePath);
    if (relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
      throw new DevicePluginError(t("pluginInvalidPath", { id: deviceId, file: source }));
    }
    return absolutePath;
  }
}
