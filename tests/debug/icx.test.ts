import { afterEach, describe, expect, test } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { compile } from "@stationeers-ic/icx";
import { IC10DebugSession } from "../../src/debug/session";

const directories: string[] = [];

afterEach(() => {
  while (directories.length) fs.rmSync(directories.pop()!, { recursive: true, force: true });
});

async function fixture() {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "icx-debug-"));
  directories.push(directory);
  const sourcePath = path.join(directory, "program.icx");
  const programPath = path.join(directory, "program.ic10");
  const manifestPath = path.join(directory, "program.m.json");
  const environmentPath = path.join(directory, "program.ic.json");
  const source = "var value = 1\nvalue += 2\nwhile value < 4 {\n value++\n yield\n}";
  fs.writeFileSync(sourcePath, source);
  const result = await compile(source, { sourceName: "program", locale: "en" });
  expect(result.diagnostics.filter((diagnostic) => diagnostic.severity === "error")).toEqual([]);
  const output = result.outputs[0]!;
  fs.writeFileSync(programPath, output.code);
  fs.writeFileSync(manifestPath, JSON.stringify({
    source: "program.icx",
    outputs: [{ name: output.name, file: output.fileName, sourceMap: output.sourceMap }],
  }));
  fs.writeFileSync(environmentPath, JSON.stringify({
    version: 1,
    chips: [{ id: 1, file: "program.ic10" }],
    devices: [{ id: 1, PrefabName: "StructureCircuitHousingCompact", chip: 1 }],
    networks: [],
  }));
  const session = new IC10DebugSession();
  const started = await session.start(programPath, environmentPath, [], {
    sourcePath,
    manifestPath,
    housing: output.name,
  });
  expect(started.errors).toEqual([]);
  return { session, sourcePath };
}

describe("IcX source-mapped debugging", () => {
  test("maps entry and stepping to the original IcX source", async () => {
    const { session, sourcePath } = await fixture();
    expect(session.getCurrentLocation()).toMatchObject({ path: sourcePath, line: 1 });
    await session.step();
    expect(session.getCurrentLocation()).toMatchObject({ path: sourcePath, line: 2 });
  });

  test("verifies and hits a breakpoint on an IcX line", async () => {
    const { session, sourcePath } = await fixture();
    expect(session.setBreakpoints(sourcePath, [{ line: 2 }])).toEqual([{ verified: true, line: 2 }]);
    const result = await session.continue();
    expect(result).toMatchObject({ stopped: true, reason: "breakpoint", chipId: 1, line: 2 });
  });

  test("rejects a line outside the source", async () => {
    const { session, sourcePath } = await fixture();
    expect(session.setBreakpoints(sourcePath, [{ line: 99 }])).toEqual([{ verified: false, line: 99 }]);
  });
});
