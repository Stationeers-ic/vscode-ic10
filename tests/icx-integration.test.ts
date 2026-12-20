import { describe, expect, test } from "bun:test";
import { fork, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import * as path from "node:path";
import { pathToFileURL } from "node:url";
import { compile } from "@stationeers-ic/icx";
import { Builer, i18n, Languages } from "@stationeers-ic/ic10";
import { getIcxManifestPath, getIcxOutputPath } from "../src/icx/output";

const ROOT = path.join(__dirname, "..");

describe("IcX extension runtime", () => {
  test("compile command uses the IcX API directly", async () => {
    const result = await compile("var value = d0.Pressure * 10 + 2");
    expect(result.diagnostics.filter((diagnostic) => diagnostic.severity === "error")).toEqual([]);
    expect(result.outputs[0]?.code).toContain("l r0 d0 Pressure");
    expect(result.outputs[0]?.memUsage.lines.used).toBe(result.outputs[0]?.lines.length);
    expect(result.outputs[0]?.memUsage.registers.used).toBe(1);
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
      expect(result.outputs[0].memUsage.lines.used).toBe(result.outputs[0].code.split("\n").length);

      const functionUri = "file:///node-icx-functions.icx";
      const functionSource = "func add(a, b) {\n return a + b\n}\nvar result = add(1, 2)";
      child.send({
        jsonrpc: "2.0",
        method: "textDocument/didOpen",
        params: { textDocument: { uri: functionUri, languageId: "icx", version: 1, text: functionSource } },
      });
      const functionResult = await request("icx/compile", { textDocument: { uri: functionUri } });
      expect(functionResult.diagnostics.filter((diagnostic: any) => diagnostic.severity === 1)).toEqual([]);
      expect(functionResult.outputs[0].code).toContain("move ra");
      expect(functionResult.outputs[0].code).toContain("j ra");
      const functionItems = await request("textDocument/completion", {
        textDocument: { uri: functionUri },
        position: { line: 3, character: 13 },
      });
      expect(functionItems.some((item: any) => item.label === "add" && item.detail === "func add(a, b)")).toBe(true);
      const functionDefinition = await request("textDocument/definition", {
        textDocument: { uri: functionUri },
        position: { line: 3, character: 14 },
      });
      expect(functionDefinition.range.start.line).toBe(0);

      const environmentSource = path.join(ROOT, "sampleWorkspace", "main.icx");
      const environmentText = "var pressure = d0.Pressure\nd0.Setting(pressure)\nd0.Activate()";
      const environmentUri = pathToFileURL(environmentSource).toString();
      child.send({
        jsonrpc: "2.0",
        method: "textDocument/didOpen",
        params: {
          textDocument: {
            uri: environmentUri,
            languageId: "icx",
            version: 1,
            text: environmentText,
          },
        },
      });
      const environmentResult = await request("icx/compile", { textDocument: { uri: environmentUri } });
      expect(environmentResult.diagnostics.filter((diagnostic: any) => diagnostic.severity === 1)).toEqual([]);
      const environmentLines = environmentText.split(/\r\n|\n|\r/);
      const memberLine = environmentLines.findIndex((line) => line.trimStart().startsWith("d0."));
      expect(memberLine).toBeGreaterThanOrEqual(0);
      const properties = await request("textDocument/completion", {
        textDocument: { uri: environmentUri },
        position: { line: memberLine, character: environmentLines[memberLine]!.indexOf("d0.") + 3 },
      });
      expect(properties.some((item: any) => item.label === "Activate" && item.detail.includes("Read | Write"))).toBe(true);
      expect(properties.some((item: any) => item.label === "Setting")).toBe(true);
      expect(properties.some((item: any) => item.label === "Pressure")).toBe(true);

      const featureUri = "file:///node-icx-features.icx";
      const featureSource = `use alias
housing Main {
 remote Storage via d5
 remote Storage2 via d4
 var values = [1, 2, 3]
 var forward = 0
 var backward = 0
 for value in values {
  forward += value
 }
 for value in reverse values {
  backward = backward * 10 + value
 }
 Storage.command = forward
 Storage2.response = backward
 var copy = Storage2.response
}
housing Storage {
 shared var command = 0
}
housing Storage2 {
 shared var response = 0
}`;
      child.send({
        jsonrpc: "2.0",
        method: "textDocument/didOpen",
        params: { textDocument: { uri: featureUri, languageId: "icx", version: 1, text: featureSource } },
      });
      const featureResult = await request("icx/compile", { textDocument: { uri: featureUri } });
      expect(featureResult.diagnostics.filter((diagnostic: any) => diagnostic.severity === 1)).toEqual([]);
      const main = featureResult.outputs.find((output: any) => output.name === "Main");
      expect(featureResult.outputs.map((output: any) => output.name)).toEqual(["Main", "Storage", "Storage2"]);
      expect(main.code).toStartWith("alias Storage d5\nalias Storage2 d4\n");
      expect(main.code).toContain("poke 0 r14");
      expect(main.code).toContain("poke 2 r14");
      expect(main.code).toContain("bge r14 3");
      expect(main.code).toContain("blt r14 0");
      expect(main.code).toContain("put Storage 0 r14");
      expect(main.code).toContain("put Storage2 0 r14");
      expect(main.code).toMatch(/get r\d+ Storage2 0/);
    } finally {
      child.kill();
    }
  });
});
