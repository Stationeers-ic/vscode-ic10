import { describe, expect, test } from "bun:test";

// Import the analyzer directly from source (Bun runs TS natively)
import { analyzeCode, findErrorLineFromSource } from "../src/lsp/ic10-analyzer";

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

  test("bounded sandbox pass never executes real sleep and still extracts symbols from loop code", async () => {
    const start = performance.now();
    const result = await analyzeCode("sleep 5\nalias Valve d0\nloop:\nyield\nj loop\n");
    const elapsed = performance.now() - start;

    expect(elapsed).toBeLessThan(2000);
    expect(result.aliases.Valve).toBe("d0");
    expect(typeof result.labels.loop).toBe("number");
  });

  test("handles files longer than 1000 sequential lines and extracts trailing declarations", async () => {
    const lines = Array.from({ length: 1100 }, () => "move r0 1");
    lines.push("alias EndValve d3");
    const result = await analyzeCode(lines.join("\n"));

    expect(result.errors).toHaveLength(0);
    expect(result.aliases.EndValve).toBe("d3");
  });

  test("attributes errors on repeated argument text to the correct line", async () => {
    const code = ["l r0 d0 BadProp", "yield", "l r0 d0 BadProp", "yield", "l r0 d0 BadProp"].join("\n");
    const result = await analyzeCode(code);
    const errorLines = result.errors.map((e) => e.line).sort((a, b) => a - b);

    expect(errorLines).toEqual([0, 2, 4]);
  });

  test("findErrorLineFromSource prefers matching error.line and searches outward before line 0", () => {
    const lines = ["yield # BadProp", "yield", "l r0 d0 BadProp"];
    expect(findErrorLineFromSource(lines, { line: 2, start: 8, length: 7, originalText: "BadProp" })).toBe(2);
    // error.line points at line 0 comment with identical substring; exact check matches line 0,
    // whereas unset line with offset matching only line 2 resolves line 2.
    expect(
      findErrorLineFromSource(["yield 1", "l r0 d0 BadProp"], { line: undefined, start: 8, length: 7, originalText: "BadProp" }),
    ).toBe(1);
    expect(
      findErrorLineFromSource(["yield", "yield", "l r0 d0 BadProp"], { line: 99, start: 8, length: 7, originalText: "BadProp" }),
    ).toBe(2);
  });

  test("inline comments and HASH strings containing # do not produce false lint errors", async () => {
    const code = ['yield # zero-arg comment', 'hcf # another', 'move r0 HASH("#") # inline hash', 'l r1 d0 Temperature # read'].join("\n");
    const result = await analyzeCode(code);
    expect(result.errors).toEqual([]);
  });
});
