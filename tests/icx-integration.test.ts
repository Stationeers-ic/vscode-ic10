import { describe, expect, test } from "bun:test";
import { fork, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import * as path from "node:path";
import { pathToFileURL } from "node:url";
import { compile } from "icx/src/index";
import { Builer, i18n, Languages } from "@stationeers-ic/ic10";
import { getIcxManifestPath, getIcxOutputPath } from "../src/icx/output";

const ROOT = path.join(__dirname, "..");

describe("IcX extension runtime", () => {
  test("compile command uses the IcX API directly", async () => {
    const result = await compile("var value = d0.Pressure * 10 + 2");
    expect(result.diagnostics.filter((diagnostic) => diagnostic.severity === "error")).toEqual([]);
    expect(result.outputs[0]?.code).toContain("l r0 d0 Pressure");
    const invalid = await compile("var value = pow(2)");
    expect(invalid.diagnostics.some((diagnostic) => diagnostic.code === "ICX226")).toBe(true);
  });

  test("writes outputs beside the source with a source-named manifest", () => {
    const source = path.join(ROOT, "sampleWorkspace", "main.icx");
    expect(getIcxOutputPath(source, "Main.ic10")).toBe(path.join(ROOT, "sampleWorkspace", "Main.ic10"));
    expect(getIcxOutputPath(source, "Storage.ic10")).toBe(path.join(ROOT, "sampleWorkspace", "Storage.ic10"));
    expect(getIcxManifestPath(source)).toBe(path.join(ROOT, "sampleWorkspace", "main.m.json"));
  });

  test("sample IcX environment initializes with connected housing pins", async () => {
    await i18n.init({ lng: "en", fallbackLng: "en", resources: Languages });
    const data = JSON.parse(readFileSync(path.join(ROOT, "sampleWorkspace", "main.ic.json"), "utf8"));
    for (const chip of data.chips) {
      chip.code = "";
      delete chip.file;
    }
    const builder = Builer.from(JSON.stringify(data));
    expect(builder.Devices.size).toBe(2);
    expect(builder.Networks.has("base")).toBe(true);
    expect(builder.Devices.get(1)?.connectedDevices.get(0)?.rawData.PrefabName).toBe("StructureFurnace");
    expect(await builder.init()).toBe(true);
  });

  test("bundled LSP runs through Node IPC with an empty PATH", async () => {
    const node = spawnSync("which", ["node"], { encoding: "utf8" }).stdout.trim();
    const child = fork(path.join(ROOT, "out", "icx", "server.mjs"), ["--node-ipc"], {
      execPath: node,
      env: { ...process.env, PATH: "" },
      stdio: ["pipe", "pipe", "pipe", "ipc"],
    });
    let nextId = 1;
    const pending = new Map<number, (value: any) => void>();
    child.on("message", (message: any) => {
      if (message.id !== undefined && pending.has(message.id)) {
        pending.get(message.id)!(message.result ?? message.error);
        pending.delete(message.id);
      }
    });
    const request = (method: string, params: unknown): Promise<any> => {
      const id = nextId++;
      const result = new Promise<any>((resolve) => pending.set(id, resolve));
      child.send({ jsonrpc: "2.0", id, method, params });
      return result;
    };
    try {
      const initialized = await request("initialize", { processId: null, rootUri: null, capabilities: {} });
      expect(initialized.capabilities.semanticTokensProvider).toBeDefined();
      child.send({ jsonrpc: "2.0", method: "initialized", params: {} });
      const uri = "file:///node-icx-test.icx";
      child.send({
        jsonrpc: "2.0",
        method: "textDocument/didOpen",
        params: { textDocument: { uri, languageId: "icx", version: 1, text: "var a = 1\na += 2" } },
      });
      const result = await request("icx/compile", { textDocument: { uri } });
      expect(result.outputs[0].code).toContain("add r0 r0 r14");

      const environmentSource = path.join(ROOT, "sampleWorkspace", "main.icx");
      const environmentUri = pathToFileURL(environmentSource).toString();
      child.send({
        jsonrpc: "2.0",
        method: "textDocument/didOpen",
        params: {
          textDocument: {
            uri: environmentUri,
            languageId: "icx",
            version: 1,
            text: readFileSync(environmentSource, "utf8"),
          },
        },
      });
      const environmentResult = await request("icx/compile", { textDocument: { uri: environmentUri } });
      expect(environmentResult.diagnostics.filter((diagnostic: any) => diagnostic.severity === 1)).toEqual([]);
      const properties = await request("textDocument/completion", {
        textDocument: { uri: environmentUri },
        position: { line: 9, character: 3 },
      });
      expect(properties.some((item: any) => item.label === "Activate" && item.detail.includes("Read | Write"))).toBe(true);
      expect(properties.some((item: any) => item.label === "Setting")).toBe(true);
      expect(properties.some((item: any) => item.label === "Pressure")).toBe(true);
    } finally {
      child.kill();
    }
  });
});
