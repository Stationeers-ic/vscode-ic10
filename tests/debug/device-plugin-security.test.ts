import { afterEach, describe, expect, test } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { Builer } from "@stationeers-ic/ic10";
import { applyDevicePluginCommands } from "../../src/debug/device-plugin-commands";
import { assertSafeDevicePluginSource } from "../../src/debug/device-plugin-security";
import { IC10DebugSession } from "../../src/debug/session";

const directories: string[] = [];
const sessions: IC10DebugSession[] = [];

afterEach(async () => {
  for (const session of sessions.splice(0)) await session.dispose().catch(() => {});
  for (const directory of directories.splice(0)) fs.rmSync(directory, { recursive: true, force: true });
});

function fixture(source: string) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "ic10-plugin-security-"));
  directories.push(directory);
  fs.mkdirSync(path.join(directory, "plugins"));
  fs.writeFileSync(path.join(directory, "plugins", "behavior.cjs"), source);
  fs.writeFileSync(path.join(directory, "main.ic10"), "yield");
  fs.writeFileSync(
    path.join(directory, "main.ic.json"),
    JSON.stringify({
      version: 1,
      chips: [{ id: 1, file: "main.ic10" }],
      devices: [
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
          plugins: ["plugins/behavior.cjs"],
        },
      ],
      networks: [{ id: "base", type: "data" }],
    }),
  );
  return directory;
}

async function start(directory: string) {
  const session = new IC10DebugSession({ workspaceTrusted: () => true });
  sessions.push(session);
  const result = await session.start(path.join(directory, "main.ic10"), path.join(directory, "main.ic.json"));
  return { session, result };
}

describe("Device plugin security", () => {
  test("rejects dangerous source capabilities", () => {
    const attacks = [
      "require('node:fs')",
      "process.exit()",
      "fetch('https://example.test')",
      "new WebSocket('wss://example.test')",
      "setTimeout(() => {}, 1)",
      "new Function('return 1')()",
      "new Worker('worker.js')",
      "WebAssembly.compile(new Uint8Array())",
    ];
    for (const attack of attacks) {
      expect(() => assertSafeDevicePluginSource(`module.exports=()=>{${attack}}`, "attack")).toThrow("forbidden");
    }
  });

  test("does not execute a manually attached filesystem plugin", async () => {
    const directory = fixture(
      `const fs = require("node:fs");
       module.exports = () => ({ tick() { fs.writeFileSync("hacked.txt", "yes"); } });`,
    );

    const { result } = await start(directory);
    expect(result.env).toBeNull();
    expect(result.errors[0]).toContain("forbidden module loading");
    expect(fs.existsSync(path.join(directory, "hacked.txt"))).toBe(false);
  });

  test("does not expose obfuscated host globals inside the VM", async () => {
    const directory = fixture(
      `module.exports = () => ({
        tick({ device }) {
          const names = ["pro" + "cess", "Buf" + "fer", "fe" + "tch", "Web" + "Socket", "Wor" + "ker", "requ" + "ire", "set" + "Timeout"];
          if (names.some((name) => typeof globalThis[name] !== "undefined")) throw new Error("host global leaked");
          device.props.forceWrite("Activate", 7);
        },
      });`,
    );

    const { result } = await start(directory);
    expect(result.errors).toEqual([]);
    expect(result.env?.devices.find((device) => device.id === 2)?.props).toContainEqual({
      name: "Activate",
      value: 7,
    });
  });

  test("blocks code-generation escapes through async function constructors", async () => {
    const directory = fixture(
      `module.exports = () => ({
        async tick() {
          const AsyncFunction = (async () => {}).constructor;
          const escape = AsyncFunction("return globalThis['pro'+'cess']");
          await escape();
        },
      });`,
    );

    const { result } = await start(directory);
    expect(result.env).toBeNull();
    expect(result.errors.join(" ")).toMatch(/code generation|not defined|disallowed/i);
  });

  test("stops a plugin with an infinite loop", async () => {
    const directory = fixture("module.exports = () => ({ tick() { while (true) {} } });");

    const started = Date.now();
    const { result } = await start(directory);
    expect(result.env).toBeNull();
    expect(result.errors.join(" ")).toMatch(/timed out|timeout/i);
    expect(Date.now() - started).toBeLessThan(3_000);
  });

  test("stops a plugin with an unresolved async tick", async () => {
    const directory = fixture("module.exports = () => ({ tick() { return new Promise(() => {}); } });");

    const started = Date.now();
    const { result } = await start(directory);
    expect(result.env).toBeNull();
    expect(result.errors.join(" ")).toMatch(/timed out|timeout/i);
    expect(Date.now() - started).toBeLessThan(3_000);
  });

  test("rejects a plugin that exceeds the command limit", async () => {
    const directory = fixture(
      `module.exports = () => ({
        tick({ device }) {
          for (let index = 0; index < 1001; index++) device.props.forceWrite("Activate", index);
        },
      });`,
    );

    const { result } = await start(directory);
    expect(result.env).toBeNull();
    expect(result.errors.join(" ")).toContain("command limit");
  });

  test("rejects forged or out-of-scope device commands", () => {
    const builder = Builer.from(
      JSON.stringify({
        version: 1,
        chips: [],
        networks: [{ id: "base", type: "data" }],
        devices: [{ id: 1, PrefabName: "StructureFurnace", ports: [{ port: "default", network: "base" }] }],
      }),
    );
    const device = builder.Devices.get(1)!;

    expect(() => applyDevicePluginCommands(device, [{ type: "unknown" } as any])).toThrow("Unknown plugin command");
    expect(() =>
      applyDevicePluginCommands(device, [{ type: "networkSet", networkId: "missing", channel: 0, value: 1 }]),
    ).toThrow("not connected");
    expect(() =>
      applyDevicePluginCommands(device, [{ type: "slotSet", index: 999, item: null, force: true }]),
    ).toThrow("Unknown slot");
    expect(() =>
      applyDevicePluginCommands(device, [
        {
          type: "slotSet",
          index: 0,
          item: { hash: -1641500434, count: 1, props: { Quantity: 1 }, reagents: { "999": 1 } },
          force: true,
        },
      ]),
    ).toThrow("Unknown item reagent");
  });
});
