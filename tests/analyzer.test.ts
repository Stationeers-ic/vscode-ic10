import { describe, expect, test } from "bun:test";

// Import the analyzer directly from source (Bun runs TS natively)
import { analyzeCode } from "../src/lsp/ic10-analyzer";

describe("IC10 Analyzer", () => {
  test("analyzeCode is a function", () => {
    expect(typeof analyzeCode).toBe("function");
  });

  test("analyzes valid code without errors", async () => {
    const code = `alias Sensor d0
alias RoomOccupied r0
main:
    yield
    l RoomOccupied Sensor Activate
    s Sensor On RoomOccupied
    j main`;

    const result = await analyzeCode(code);

    expect(result.errors).toHaveLength(0);
    expect(result.aliases).toHaveProperty("Sensor");
    expect(result.aliases).toHaveProperty("RoomOccupied");
    expect(result.labels).toHaveProperty("main");
  });

  test("detects invalid argument count", async () => {
    const code = `alias Sensor d0
alias RoomOccupied r0
main:
    yield
    l RoomOccupied Sensor Activate 1 2 3 4
    s Sensor On RoomOccupied
    j main`;

    const result = await analyzeCode(code);

    expect(result.errors.length).toBeGreaterThan(0);
    expect(result.errors[0].message).toContain("argument");
    expect(result.errors[0].line).toBe(4); // 0-indexed line 4 = line 5 in editor
  });

  test("detects extra s arguments on the first line", async () => {
    const result = await analyzeCode("s LED Color 0 0 1\n");

    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]).toMatchObject({
      line: 0,
      start: 0,
      length: 17,
      severity: "strong",
      code: "ARGUMENT_ERROR",
    });
    expect(result.errors[0].message).toContain("Invalid count of arguments: 5 (expected: 3)");
  });

  test("extracts aliases correctly", async () => {
    const code = `alias Sensor d0
alias Lights d1
alias RoomOccupied r0`;

    const result = await analyzeCode(code);

    expect(result.aliases).toHaveProperty("Sensor", "d0");
    expect(result.aliases).toHaveProperty("Lights", "d1");
    expect(result.aliases).toHaveProperty("RoomOccupied", "r0");
  });

  test("extracts labels correctly", async () => {
    const code = `alias Sensor d0
main:
    yield
    j main`;

    const result = await analyzeCode(code);

    expect(result.labels).toHaveProperty("main");
  });

  test("handles empty code", async () => {
    const code = "";

    const result = await analyzeCode(code);

    expect(result.errors).toHaveLength(0);
    // Empty code still has default aliases (sp, ra)
    expect(result.aliases).toHaveProperty("sp");
    expect(result.aliases).toHaveProperty("ra");
  });

  test("handles code with only comments", async () => {
    const code = `# This is a comment
# Another comment`;

    const result = await analyzeCode(code);

    expect(result.errors).toHaveLength(0);
  });

  test("validates instruction argument types", async () => {
    const code = `alias Sensor d0
move r0 Sensor`;

    const result = await analyzeCode(code);

    // Should have error because move expects register, not alias to device
    expect(result.errors.length).toBeGreaterThan(0);
  });
});
