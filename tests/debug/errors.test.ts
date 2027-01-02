import { expect, test } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { IC10DebugSession } from "../../src/debug/session";

function makeEnvironment(code: string) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "ic10-debug-errors-"));
  const program = path.join(directory, "main.ic10");
  const environment = path.join(directory, "main.ic.json");
  fs.writeFileSync(program, code);
  fs.writeFileSync(
    environment,
    JSON.stringify({
      version: 1,
      chips: [{ id: 1, file: "main.ic10" }],
      devices: [{ id: 1, PrefabName: "StructureCircuitHousingCompact", chip: 1 }],
      networks: [],
    }),
  );
  return { directory, program, environment };
}

test("reports a validation error with a 1-based source location", async () => {
  const { directory, program, environment } = makeEnvironment("s LED Color 0 0 1\n");
  try {
    const session = new IC10DebugSession();
    const result = await session.start(program, environment);

    expect(result.env).toBeNull();
    expect(result.errors).toEqual([
      "main.ic10:1:1 (IC10 line 0) ARGUMENT_ERROR: Invalid count of arguments: 5 (expected: 3)",
    ]);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test("reports a runtime error with a 1-based source location and 0-based IC10 line", async () => {
  const { directory, program, environment } = makeEnvironment("l r0 d0 On\nyield\n");
  try {
    const session = new IC10DebugSession();
    expect((await session.start(program, environment)).errors).toEqual([]);

    const result = await session.step();

    expect(result?.errors).toHaveLength(1);
    expect(result?.errors[0]).toContain("main.ic10:1:1 (IC10 line 0)");
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
