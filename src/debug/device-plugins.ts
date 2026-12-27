import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as os from "node:os";
import * as path from "node:path";
import { performance } from "node:perf_hooks";

import type { Device, DevicePlugin, DevicePluginFactory, ItemName } from "@stationeers-ic/ic10";
import { ItemEntity, Items } from "@stationeers-ic/ic10";

import { t } from "../i18n";

export interface DevicePluginHostOptions {
  workspaceTrusted?: () => boolean;
  clock?: () => number;
  sharedPluginDirectory?: (environmentDirectory: string) => string;
}

interface LoadedDevicePlugin {
  device: Device;
  source: string;
  plugin: DevicePlugin;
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
    try {
      for (const device of configuredDevices) {
        for (const source of device.plugins) {
          const absolutePath = this.resolvePluginPath(device.id, source, environmentDirectory);
          let factory: DevicePluginFactory;
          try {
            if (!fs.existsSync(absolutePath) || !fs.statSync(absolutePath).isFile()) {
              throw new DevicePluginError(t("pluginNotFound", { id: device.id, file: source }));
            }
            const resolved = require.resolve(absolutePath);
            delete require.cache[resolved];
            const exported = require(resolved) as unknown;
            if (typeof exported !== "function") {
              throw new DevicePluginError(t("pluginInvalidExport", { id: device.id, file: source }));
            }
            factory = exported as DevicePluginFactory;
          } catch (error) {
            if (error instanceof DevicePluginError) throw error;
            throw new Error(t("pluginLoadFailed", { id: device.id, file: source, message: message(error) }), {
              cause: error,
            });
          }

          let plugin: DevicePlugin;
          try {
            plugin = factory();
            if (!plugin || typeof plugin.tick !== "function") {
              throw new DevicePluginError(t("pluginInvalidInstance", { id: device.id, file: source }));
            }
          } catch (error) {
            if (error instanceof DevicePluginError) throw error;
            throw new Error(t("pluginLoadFailed", { id: device.id, file: source, message: message(error) }), {
              cause: error,
            });
          }
          this.bindings.push({ device, source, plugin });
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
        await binding.plugin.tick({
          device: binding.device,
          now,
          deltaMs,
          tick,
          createItem: (itemName: ItemName, amount = 1) => {
            const hash = Items.getByValue(itemName);
            if (hash === undefined) throw new Error(t("pluginUnknownItem", { item: itemName }));
            return new ItemEntity(hash, amount);
          },
        });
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

    const bindings = this.bindings.splice(0);
    let firstError: unknown;
    for (const binding of bindings) {
      try {
        await binding.plugin.dispose?.();
      } catch (error) {
        firstError ??= new Error(
          t("pluginDisposeFailed", { id: binding.device.id, file: binding.source, message: message(error) }),
          { cause: error },
        );
      }
    }
    if (firstError) throw firstError;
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
