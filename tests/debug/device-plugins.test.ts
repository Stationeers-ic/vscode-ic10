import { afterEach, describe, expect, test } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import type { EnvSchema } from "@stationeers-ic/ic10";
import { IC10DebugSession, type IC10DebugSessionOptions } from "../../src/debug/session";

const directories: string[] = [];
const sessions: IC10DebugSession[] = [];

afterEach(async () => {
  for (const session of sessions.splice(0)) {
    await session.dispose().catch(() => {});
  }
  for (const directory of directories.splice(0)) {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

interface FixtureOptions {
  code?: string;
  plugins?: string[];
  slots?: Array<{ index: number; item: string; amount: number }>;
  secondChip?: boolean;
  secondFurnace?: boolean;
}

function makeFixture(options: FixtureOptions = {}) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "ic10-device-plugins-"));
  directories.push(directory);
  fs.mkdirSync(path.join(directory, "plugins"), { recursive: true });
  const program = path.join(directory, "main.ic10");
  const environment = path.join(directory, "main.ic.json");
  fs.writeFileSync(program, options.code ?? "yield\n");

  const chips: any[] = [{ id: 1, file: "main.ic10" }];
  const devices: any[] = [
    {
      id: 1,
      PrefabName: "StructureCircuitHousingCompact",
      chip: 1,
      ports: [{ port: "default", network: "base" }],
      pins: [{ pin: "d0", device: 2 }],
    },
    {
      id: 2,
      PrefabName: "StructureFurnace",
      ports: [{ port: "default", network: "base" }],
      plugins: options.plugins ?? ["plugins/behavior.cjs"],
      slots: options.slots,
    },
  ];
  if (options.secondChip) {
    chips.push({ id: 2, file: "chip2.ic10" });
    fs.writeFileSync(path.join(directory, "chip2.ic10"), "yield\n");
    devices.push({
      id: 3,
      PrefabName: "StructureCircuitHousingCompact",
      chip: 2,
      ports: [{ port: "default", network: "base" }],
    });
  }
  if (options.secondFurnace) {
    devices.push({
      id: 4,
      PrefabName: "StructureFurnace",
      ports: [{ port: "default", network: "base" }],
      plugins: options.plugins ?? ["plugins/behavior.cjs"],
    });
  }
  fs.writeFileSync(
    environment,
    JSON.stringify({ version: 1, chips, devices, networks: [{ id: "base", type: "data" }] }),
  );
  return { directory, program, environment };
}

function writePlugin(directory: string, name: string, code: string): void {
  fs.writeFileSync(path.join(directory, "plugins", name), code);
}

async function startSession(
  fixture: { program: string; environment: string },
  options: IC10DebugSessionOptions = {},
) {
  const session = new IC10DebugSession({ workspaceTrusted: () => true, ...options });
  sessions.push(session);
  const result = await session.start(fixture.program, fixture.environment);
  return { session, result };
}

function deviceData(env: EnvSchema, id: number) {
  return env.devices.find((device) => device.id === id);
}

function property(env: EnvSchema, id: number, name: string) {
  return deviceData(env, id)?.props?.find((entry) => entry.name === name)?.value;
}

describe("IC10 device plugins", () => {
  test("runs an initial async pass and awaits mutations between IC10 lines", async () => {
    const fixture = makeFixture({ code: "yield\nl r0 d0 Activate\n" });
    writePlugin(
      fixture.directory,
      "behavior.cjs",
      `module.exports = () => {
        let value = 0;
        return {
          async tick({ device }) {
            await Promise.resolve();
            value += 1;
            device.props.forceWrite("Activate", value);
          },
        };
      };`,
    );

    const { session, result } = await startSession(fixture);
    expect(result.errors).toEqual([]);
    expect(property(result.env!, 2, "Activate")).toBe(1);

    const yielded = await session.step();
    expect(property(yielded!.env, 2, "Activate")).toBe(2);
    await session.step();
    expect(session.getRegisters(1).r0).toBe(2);
  });

  test("keeps factory state independent and preserves plugin order", async () => {
    const fixture = makeFixture({
      plugins: ["plugins/behavior.cjs", "plugins/double.cjs"],
      secondFurnace: true,
    });
    writePlugin(
      fixture.directory,
      "behavior.cjs",
      `module.exports = () => {
        let count = 0;
        return { tick({ device }) { device.props.forceWrite("Activate", ++count); } };
      };`,
    );
    writePlugin(
      fixture.directory,
      "double.cjs",
      `module.exports = () => ({
        tick({ device }) {
          if (device.id === 2) device.props.forceWrite("Activate", device.props.forceRead("Activate") * 2);
        },
      });`,
    );

    const { session, result } = await startSession(fixture);
    expect(property(result.env!, 2, "Activate")).toBe(2);
    expect(property(result.env!, 4, "Activate")).toBe(1);

    const stepped = await session.step();
    expect(property(stepped!.env, 2, "Activate")).toBe(4);
    expect(property(stepped!.env, 4, "Activate")).toBe(2);
  });

  test("runs one plugin pass after a global multi-chip step", async () => {
    const fixture = makeFixture({ secondChip: true });
    writePlugin(
      fixture.directory,
      "behavior.cjs",
      `module.exports = () => ({
        tick({ device, tick }) { device.props.forceWrite("Activate", tick); },
      });`,
    );

    const { session, result } = await startSession(fixture);
    expect(property(result.env!, 2, "Activate")).toBe(0);
    const stepped = await session.step();
    expect(property(stepped!.env, 2, "Activate")).toBe(1);
  });

  test("switches the example branch after ten seconds using the plugin clock", async () => {
    let now = 0;
    const fixture = makeFixture({
      code: "l r14 d0 Activate\nbne r14 0 3\ns d0 Activate 1\nyield\nj 0\n",
    });
    writePlugin(
      fixture.directory,
      "behavior.cjs",
      `module.exports = () => {
        let activatedAt;
        return {
          tick({ device, now }) {
            const active = device.props.forceRead("Activate") === 1;
            if (!active) {
              activatedAt = undefined;
              return;
            }
            activatedAt ??= now;
            if (now - activatedAt >= 10000) {
              device.props.forceWrite("Activate", 0);
              activatedAt = undefined;
            }
          },
        };
      };`,
    );

    const { session } = await startSession(fixture, { clock: () => now });
    await session.step();
    await session.step();
    await session.step();
    now = 9_999;
    await session.step();
    await session.step();

    now = 10_000;
    const loadedActive = await session.step();
    expect(session.getRegisters(1).r14).toBe(1);
    expect(property(loadedActive!.env, 2, "Activate")).toBe(0);
    await session.step();
    expect(session.getCurrentLine()).toBe(4);

    await session.step();
    await session.step();
    await session.step();
    expect(session.getRegisters(1).r14).toBe(0);
    await session.step();
    expect(session.getCurrentLine()).toBe(3);
  });

  test("changes real slot contents through createItem", async () => {
    const fixture = makeFixture({ slots: [{ index: 0, item: "ItemIronOre", amount: 2 }] });
    writePlugin(
      fixture.directory,
      "behavior.cjs",
      `module.exports = () => ({
        tick({ device, createItem }) {
          device.slots.getSlot(0).putItem(createItem("ItemSteelIngot", 3), true);
        },
      });`,
    );

    const { result } = await startSession(fixture);
    expect(result.errors).toEqual([]);
    expect(deviceData(result.env!, 2)?.slots).toEqual([{ index: 0, item: "ItemSteelIngot", amount: 3 }]);
  });

  test("roundtrips fractional item reagents through the worker", async () => {
    const fixture = makeFixture();
    writePlugin(
      fixture.directory,
      "behavior.cjs",
      `module.exports = () => ({
        tick({ device, tick, createItem }) {
          if (tick === 0) {
            const item = createItem("ItemReagentMix", 2);
            item.setReagent(-666742878, 1.25);
            item.setReagent(-1172078909, 0.75);
            device.slots.getSlot(0).putItem(item, true);
            return;
          }
          const iron = device.slots.getSlot(0).getItem().getReagent(-666742878);
          device.props.forceWrite("Activate", iron);
        },
      });`,
    );

    const { session, result } = await startSession(fixture);
    expect(result.errors).toEqual([]);
    expect(deviceData(result.env!, 2)?.slots?.[0]?.reagents).toEqual([
      { name: "Iron", amount: 1.25 },
      { name: "Copper", amount: 0.75 },
    ]);

    const stepped = await session.step();
    expect(property(stepped!.env, 2, "Activate")).toBe(1.25);
  });

  test("loads absolute plugin paths only from the configured shared directory", async () => {
    const fixture = makeFixture();
    writePlugin(
      fixture.directory,
      "behavior.cjs",
      `module.exports = () => ({
        tick({ device }) { device.props.forceWrite("Activate", 5); },
      });`,
    );
    const sharedDirectory = path.join(fixture.directory, "plugins");
    const absolutePath = path.join(sharedDirectory, "behavior.cjs");
    const environment = JSON.parse(fs.readFileSync(fixture.environment, "utf8"));
    environment.devices.find((device: any) => device.id === 2).plugins = [absolutePath];
    fs.writeFileSync(fixture.environment, JSON.stringify(environment));

    const allowed = await startSession(fixture, { sharedPluginDirectory: () => sharedDirectory });
    expect(allowed.result.errors).toEqual([]);
    expect(property(allowed.result.env!, 2, "Activate")).toBe(5);

    const rejected = await startSession(fixture, {
      sharedPluginDirectory: () => path.join(fixture.directory, "another-directory"),
    });
    expect(rejected.result.env).toBeNull();
    expect(rejected.result.errors[0]).toContain("shared download directory");
  });

  test("rejects untrusted workspaces and invalid plugin paths", async () => {
    const untrustedFixture = makeFixture();
    writePlugin(untrustedFixture.directory, "behavior.cjs", "module.exports = () => ({ tick() {} });");
    const untrusted = await startSession(untrustedFixture, { workspaceTrusted: () => false });
    expect(untrusted.result).toEqual({ errors: ["Device plugins require a trusted workspace."], env: null });

    const pathFixture = makeFixture({ plugins: ["../outside.cjs"] });
    const invalidPath = await startSession(pathFixture);
    expect(invalidPath.result.env).toBeNull();
    expect(invalidPath.result.errors[0]).toContain("project-relative .cjs path");
  });

  test("reports missing files and invalid exports with device context", async () => {
    const missingFixture = makeFixture({ plugins: ["plugins/missing.cjs"] });
    const missing = await startSession(missingFixture);
    expect(missing.result.errors).toEqual(["Device 2 plugin not found: plugins/missing.cjs"]);

    const exportFixture = makeFixture();
    writePlugin(exportFixture.directory, "behavior.cjs", "module.exports = { tick() {} };");
    const invalid = await startSession(exportFixture);
    expect(invalid.result.errors[0]).toContain("Plugin must export a factory");
  });

  test("stops the session after a tick error", async () => {
    const fixture = makeFixture();
    writePlugin(
      fixture.directory,
      "behavior.cjs",
      `module.exports = () => ({
        tick({ tick }) { if (tick > 0) throw new Error("boom"); },
      });`,
    );

    const { session, result } = await startSession(fixture);
    expect(result.errors).toEqual([]);
    await expect(session.step()).rejects.toThrow("Device 2 plugin plugins/behavior.cjs failed during tick: boom");
    expect(session.isFinished()).toBe(true);
  });

  test("disposes each instance when the program finishes", async () => {
    const fixture = makeFixture({ code: "move r0 1" });
    writePlugin(
      fixture.directory,
      "behavior.cjs",
      `module.exports = () => {
        let ticks = 0;
        return {
          tick() { ticks += 1; },
          dispose() { if (ticks < 1) throw new Error("dispose called before tick"); },
        };
      };`,
    );

    const { session, result } = await startSession(fixture);
    expect(result.errors).toEqual([]);
    await session.step();
    expect(await session.step()).toBeNull();
  });
});
