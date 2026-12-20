import { afterEach, describe, expect, test } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { compile } from "@stationeers-ic/icx";
import { IC10DebugSession } from "../../src/debug/session";
import { createDebugVariables } from "../../src/icx/output";

const directories: string[] = [];

afterEach(() => {
  while (directories.length) fs.rmSync(directories.pop()!, { recursive: true, force: true });
});

async function fixture(
  source = "var value = 1\nvalue += 2\nwhile value < 4 {\n value++\n yield\n}",
  beforeStart?: (session: IC10DebugSession, sourcePath: string) => void,
  environmentChipFile?: string,
  sourceName = "program",
) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "icx-debug-"));
  directories.push(directory);
  environmentChipFile ??= `${sourceName}.ic10`;
  const sourcePath = path.join(directory, `${sourceName}.icx`);
  const programPath = path.join(directory, `${sourceName}.ic10`);
  const manifestPath = path.join(directory, `${sourceName}.m.json`);
  const environmentPath = path.join(directory, `${sourceName}.ic.json`);
  fs.writeFileSync(sourcePath, source);
  const result = await compile(source, { sourceName, locale: "en" });
  expect(result.diagnostics.filter((diagnostic) => diagnostic.severity === "error")).toEqual([]);
  const output = result.outputs[0]!;
  fs.writeFileSync(programPath, output.code);
  fs.writeFileSync(manifestPath, JSON.stringify({
    source: `${sourceName}.icx`,
    outputs: [{
      name: output.name,
      file: output.fileName,
      sourceMap: output.sourceMap,
      variables: createDebugVariables(result.analysis, output.name),
      consoleEvents: output.consoleEvents,
    }],
  }));
  if (environmentChipFile !== `${sourceName}.ic10`) {
    const staleCode = ["move r14 2", "poke 0 r14", ...Array.from({ length: 20 }, () => "yield")].join("\n");
    fs.writeFileSync(path.join(directory, environmentChipFile), staleCode);
  }
  fs.writeFileSync(environmentPath, JSON.stringify({
    version: 1,
    chips: [{ id: 1, file: environmentChipFile }],
    devices: [{ id: 1, PrefabName: "StructureCircuitHousingCompact", chip: 1 }],
    networks: [],
  }));
  const session = new IC10DebugSession();
  beforeStart?.(session, sourcePath);
  const started = await session.start(programPath, environmentPath, [], {
    sourcePath,
    manifestPath,
    housing: output.name,
  });
  expect(started.errors).toEqual([]);
  return { session, sourcePath, programPath };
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

  test("keeps a breakpoint requested before the chips finish loading", async () => {
    const { session } = await fixture(undefined, (pendingSession, sourcePath) => {
      expect(pendingSession.setBreakpoints(sourcePath, [{ line: 2 }])).toEqual([{ verified: false, line: 2 }]);
    });

    const result = await session.continue();

    expect(result).toMatchObject({ stopped: true, reason: "breakpoint", chipId: 1, line: 2 });
  });

  test("does not clear IcX breakpoints when another source is updated", async () => {
    const { session, sourcePath, programPath } = await fixture();
    session.setBreakpoints(sourcePath, [{ line: 2 }]);

    session.setBreakpoints(programPath, []);
    const result = await session.continue();

    expect(result).toMatchObject({ stopped: true, reason: "breakpoint", chipId: 1, line: 2 });
  });

  test("rejects a line outside the source", async () => {
    const { session, sourcePath } = await fixture();
    expect(session.setBreakpoints(sourcePath, [{ line: 99 }])).toEqual([{ verified: false, line: 99 }]);
  });

  test("reads the current value of a register variable", async () => {
    const { session } = await fixture();
    await session.step();

    expect(session.getIcxVariableValue("value")).toEqual({ value: 1, location: "r0" });
  });

  test("reads a shared variable from local IC10 memory", async () => {
    const source = "housing program {\n shared var value = 1\n value += 2\n yield\n yield\n}";
    const { session } = await fixture(source);
    for (let index = 0; index < 9; index++) await session.step();

    expect(session.getIcxVariableValue("value")).toEqual({ value: 3, location: "db[0]", shared: true, housing: "program" });
  });

  test("reads arrays, elements and length", async () => {
    const { session, sourcePath } = await fixture("var values = [1, 2, 3]\nyield");
    session.setBreakpoints(sourcePath, [{ line: 2 }]);
    await session.continue();

    expect(session.getIcxVariableValue("values")).toEqual({ value: [1, 2, 3], location: "db[0..2]" });
    expect(session.getIcxVariableValue("values[1]")).toEqual({ value: 2, location: "db[1]" });
    expect(session.getIcxVariableValue("values.length")).toEqual({ value: 3, location: "values.length" });
  });

  test("prints strings, arrays, expressions and an empty message without generating IC10", async () => {
    const source = `var a = 555
debug.log("Message", a)
var values = [1, 2, 3]
debug.warn("Array", values, values[1], values.length)
debug.error("Sum", a + values[2])
debug.log()`;
    const { session, sourcePath } = await fixture(source);
    const outputs: Array<{ level: string; text: string; sourcePath: string; line: number; column: number }> = [];
    session.onConsoleOutput((output) => outputs.push(output));

    while (await session.step()) {}

    expect(outputs).toEqual([
      { level: "log", text: "Message 555", sourcePath, line: 2, column: 1 },
      { level: "warn", text: "Array [1, 2, 3] 2 3", sourcePath, line: 4, column: 1 },
      { level: "error", text: "Sum 558", sourcePath, line: 5, column: 1 },
      { level: "log", text: "", sourcePath, line: 6, column: 1 },
    ]);
  });

  test("distinguishes Main.ic10 from main.ic10 when printing arrays", async () => {
    const source = `use comment defines
const furnaceHash = HASH("StructureFurnace")
const packedText = STR("Hello")
const aaa = 4
housing Main {
 debug.log("Acceleration", LogicType.Acceleration)
 debug.log("packedText", packedText)
 var values = [10, 20, 30]
 debug.warn(values)
}`;
    const { session } = await fixture(source, undefined, "main.ic10", "Main");
    const outputs: string[] = [];
    session.onConsoleOutput((output) => outputs.push(output.text));

    while (await session.step()) {}

    expect(outputs).toEqual(["Acceleration 216", "packedText 310939249775", "[10, 20, 30]"]);
  });

  test("prints HASH and STR constants from debug events", async () => {
    const source = `use comment defines
const furnaceHash = HASH("StructureFurnace")
const packedText = STR("Hello")
const aaa = 4
housing program {
 debug.log("furnaceHash", furnaceHash)
 debug.log("packedText", packedText)
}`;
    const { session } = await fixture(source);
    const outputs: string[] = [];
    session.onConsoleOutput((output) => outputs.push(output.text));

    while (await session.step()) {}

    expect(outputs).toEqual(["furnaceHash 1947944864", "packedText 310939249775"]);
  });

  test("resolves compile-time constants on hover and in the defines scope", async () => {
    const source = `use comment defines alias
const furnaceHash = HASH("StructureCircuitHousingCompact")
const furnaceName = HASH("Furnace")
const packedText = STR("Hello")
const aaa = 4
housing Main {
 debug.log("Acceleration", LogicType.Acceleration)
 debug.log("packedText", packedText)
 batch(furnaceHash, "Furnace").write(Activate, 1)
 batch("StructureCircuitHousingCompact", furnaceName).write(On, 1)
 d0.Activate = 1
}`;
    const { session, sourcePath } = await fixture(source);
    session.setBreakpoints(sourcePath, [{ line: 9 }]);
    await session.continue();

    expect(session.getIcxVariableValue("furnaceHash")).toEqual({ value: 2037291645, location: "const" });
    expect(session.getIcxVariableValue("furnaceName")).toEqual({ value: -2085733260, location: "const" });
    expect(session.getIcxVariableValue("packedText")).toEqual({ value: 310939249775, location: "const" });
    expect(session.getIcxVariableValue("aaa")).toEqual({ value: 4, location: "const" });
    expect(session.getDefines()).toMatchObject({
      furnaceHash: { type: "const", value: "2037291645" },
      packedText: { type: "const", value: "310939249775" },
      aaa: { type: "const", value: "4" },
    });
  });

  test("repeats console events on each loop iteration", async () => {
    const source = `var i = 0
while i < 2 {
 debug.log("i", i)
 i++
 yield
}`;
    const { session } = await fixture(source);
    const outputs: string[] = [];
    session.onConsoleOutput((output) => outputs.push(output.text));

    while (await session.step()) {}

    expect(outputs).toEqual(["i 0", "i 1"]);
  });

  test("marks shared values with their housing", async () => {
    const source = `housing program {
 shared var value = 20
 debug.log("Value", value)
 yield
}`;
    const { session } = await fixture(source);
    const outputs: string[] = [];
    session.onConsoleOutput((output) => outputs.push(output.text));

    while (await session.step()) {}

    expect(outputs).toEqual(["Value [shared program] 20"]);
  });

  test("resolves a shadowed variable in the current scope", async () => {
    const source = "var value = 1\nif true {\n var value = 2\n yield\n}\nvalue += 1\nyield";
    const { session, sourcePath } = await fixture(source);
    session.setBreakpoints(sourcePath, [{ line: 4 }]);
    await session.continue();
    expect(session.getIcxVariableValue("value")).toEqual({ value: 2, location: "r1" });

    session.setBreakpoints(sourcePath, [{ line: 6 }]);
    await session.continue();
    expect(session.getIcxVariableValue("value")).toEqual({ value: 1, location: "r0" });
  });
});
