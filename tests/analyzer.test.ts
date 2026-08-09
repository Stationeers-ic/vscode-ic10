import { describe, expect, test } from "bun:test";
import * as path from "node:path";

// Import the analyzer
const analyzerPath = path.join(__dirname, "..", "out", "lsp", "ic10-analyzer.js");
const { analyzeCode } = require(analyzerPath);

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
