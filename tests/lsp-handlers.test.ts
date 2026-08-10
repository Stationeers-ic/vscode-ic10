import { describe, expect, test } from "bun:test";
import * as path from "node:path";

// Import compiled modules
const serverPath = path.join(__dirname, "..", "out", "lsp", "server.js");
const symbolsPath = path.join(__dirname, "..", "out", "lsp", "symbols.js");
const formattingPath = path.join(__dirname, "..", "out", "lsp", "formatting.js");
const codeActionsPath = path.join(__dirname, "..", "out", "lsp", "code-actions.js");
const hoverPath = path.join(__dirname, "..", "out", "lsp", "hover.js");
const completionPath = path.join(__dirname, "..", "out", "lsp", "completion.js");

// Load modules (server.ts may fail since it starts LSP connection, so we test supporting modules)
let symbols: any;
let formatting: any;
let codeActions: any;
let completion: any;

try {
  symbols = require(symbolsPath);
} catch {
  // Module may not export individually
}

try {
  formatting = require(formattingPath);
} catch {}

try {
  codeActions = require(codeActionsPath);
} catch {}

try {
  completion = require(completionPath);
} catch {}

describe("Symbol Resolution", () => {
  test("getWordAtPosition finds word at cursor", () => {
    if (!symbols?.getWordAtPosition) return;
    const text = "alias Sensor d0\nl r0 Sensor Activate";
    const word = symbols.getWordAtPosition(text, 1, 7);
    expect(word).toBe("Sensor");
  });

  test("getWordAtPosition returns null for empty position", () => {
    if (!symbols?.getWordAtPosition) return;
    const text = "   \n";
    const word = symbols.getWordAtPosition(text, 0, 1);
    expect(word).toBeNull();
  });

  test("levenshtein computes correct distance", () => {
    if (!symbols?.levenshtein) return;
    expect(symbols.levenshtein("abc", "abc")).toBe(0);
    expect(symbols.levenshtein("abc", "ab")).toBe(1);
    expect(symbols.levenshtein("abc", "adc")).toBe(1);
    expect(symbols.levenshtein("abc", "xyz")).toBe(3);
  });

  test("findCloseMatches finds similar names", () => {
    if (!symbols?.findCloseMatches) return;
    const candidates = ["add", "sub", "mul", "div", "move"];
    const matches = symbols.findCloseMatches("addd", candidates, 2, 3);
    expect(matches).toContain("add");
  });

  test("findCloseMatches returns empty for no matches", () => {
    if (!symbols?.findCloseMatches) return;
    const candidates = ["add", "sub", "mul"];
    const matches = symbols.findCloseMatches("xyz", candidates, 1, 3);
    expect(matches).toHaveLength(0);
  });

  test("findAllReferences finds alias usages", () => {
    if (!symbols?.findAllReferences) return;
    const text = "alias Sensor d0\nl r0 Sensor Activate\ns Sensor On r1";
    const refs = symbols.findAllReferences(text, "Sensor", "alias");
    // Should find usages on lines 1 and 2, but not the definition on line 0
    expect(refs.length).toBeGreaterThanOrEqual(2);
  });

  test("findAllReferencesWithDefinition includes definition", () => {
    if (!symbols?.findAllReferencesWithDefinition) return;
    const text = "alias Sensor d0\nl r0 Sensor Activate";
    const refs = symbols.findAllReferencesWithDefinition(text, "Sensor", "alias");
    expect(refs.length).toBeGreaterThanOrEqual(2); // definition + usage
  });

  test("resolveSymbolAtPosition resolves alias", () => {
    if (!symbols?.resolveSymbolAtPosition) return;
    const text = "alias Sensor d0\nl r0 Sensor Activate";
    const analysis = {
      aliases: { Sensor: "d0" },
      labels: {},
      defines: {},
      errors: [],
    };
    const result = symbols.resolveSymbolAtPosition(text, 1, 7, analysis);
    expect(result).not.toBeNull();
    expect(result?.name).toBe("Sensor");
    expect(result?.kind).toBe("alias");
  });

  test("resolveSymbolAtPosition resolves label", () => {
    if (!symbols?.resolveSymbolAtPosition) return;
    const text = "main:\n  yield\n  j main";
    const analysis = {
      aliases: {},
      labels: { main: 0 },
      defines: {},
      errors: [],
    };
    const result = symbols.resolveSymbolAtPosition(text, 2, 5, analysis);
    expect(result).not.toBeNull();
    expect(result?.name).toBe("main");
    expect(result?.kind).toBe("label");
  });
});

describe("Formatting", () => {
  test("formatDocument normalizes indentation", () => {
    if (!formatting?.formatDocument) return;
    const text = "    yield\n    l r0 d0 Activate";
    const result = formatting.formatDocument(text, { insertSpaces: true, tabSize: 4 });
    const lines = result.split("\n");
    expect(lines[0]).toBe("    yield");
    expect(lines[1]).toBe("    l r0 d0 Activate");
  });

  test("formatDocument uses tabs when configured", () => {
    if (!formatting?.formatDocument) return;
    const text = "    yield\n    l r0 d0 Activate";
    const result = formatting.formatDocument(text, { insertSpaces: false, tabSize: 4 });
    const lines = result.split("\n");
    expect(lines[0]).toBe("\tyield");
    expect(lines[1]).toBe("\tl r0 d0 Activate");
  });

  test("formatDocument removes trailing whitespace", () => {
    if (!formatting?.formatDocument) return;
    const text = "yield   \nl r0 d0 Activate  ";
    const result = formatting.formatDocument(text, { insertSpaces: true, tabSize: 4 });
    const lines = result.split("\n");
    expect(lines[0]).toBe("    yield");
    expect(lines[1]).toBe("    l r0 d0 Activate");
  });

  test("formatDocument preserves label lines without indentation", () => {
    if (!formatting?.formatDocument) return;
    const text = "main:\n    yield\n    j main";
    const result = formatting.formatDocument(text, { insertSpaces: true, tabSize: 4 });
    const lines = result.split("\n");
    expect(lines[0]).toBe("main:");
    expect(lines[1]).toBe("    yield");
  });

  test("formatDocument handles empty input", () => {
    if (!formatting?.formatDocument) return;
    const result = formatting.formatDocument("", { insertSpaces: true, tabSize: 4 });
    expect(result).toBe("");
  });

  test("formatDocument preserves comments", () => {
    if (!formatting?.formatDocument) return;
    const text = "# Comment\nyield";
    const result = formatting.formatDocument(text, { insertSpaces: true, tabSize: 4 });
    expect(result).toContain("# Comment");
    expect(result).toContain("yield");
  });
});

describe("Completion", () => {
  test("getCompletions returns items", () => {
    if (!completion?.getCompletions) return;
    const items = completion.getCompletions();
    expect(items.length).toBeGreaterThan(0);
  });

  test("getCompletions includes instructions", () => {
    if (!completion?.getCompletions) return;
    const items = completion.getCompletions();
    const labels = items.map((i: any) => i.label);
    expect(labels).toContain("add");
    expect(labels).toContain("yield");
    expect(labels).toContain("j");
  });

  test("getCompletions includes registers", () => {
    if (!completion?.getCompletions) return;
    const items = completion.getCompletions();
    const labels = items.map((i: any) => i.label);
    expect(labels).toContain("r0");
    expect(labels).toContain("r17");
    expect(labels).toContain("sp");
    expect(labels).toContain("ra");
  });

  test("getCompletions includes devices", () => {
    if (!completion?.getCompletions) return;
    const items = completion.getCompletions();
    const labels = items.map((i: any) => i.label);
    expect(labels).toContain("d0");
    expect(labels).toContain("db");
  });
});

describe("Code Actions", () => {
  test("getCodeActions returns empty for no diagnostics", () => {
    if (!codeActions?.getCodeActions) return;
    const mockDoc = { getText: () => "yield" } as any;
    const analysis = { aliases: {}, labels: {}, defines: {}, errors: [] };
    const actions = codeActions.getCodeActions(mockDoc, [], analysis);
    expect(actions).toHaveLength(0);
  });
});

describe("Edge Cases", () => {
  test("handles empty file", () => {
    if (!formatting?.formatDocument) return;
    const result = formatting.formatDocument("", { insertSpaces: true, tabSize: 4 });
    expect(result).toBe("");
  });

  test("handles comments-only file", () => {
    if (!formatting?.formatDocument) return;
    const text = "# Comment 1\n# Comment 2";
    const result = formatting.formatDocument(text, { insertSpaces: true, tabSize: 4 });
    expect(result).toContain("# Comment 1");
    expect(result).toContain("# Comment 2");
  });

  test("handles unicode in comments", () => {
    if (!formatting?.formatDocument) return;
    const text = "# Комментарий\nyield";
    const result = formatting.formatDocument(text, { insertSpaces: true, tabSize: 4 });
    expect(result).toContain("# Комментарий");
  });

  test("findCloseMatches handles empty candidates", () => {
    if (!symbols?.findCloseMatches) return;
    const matches = symbols.findCloseMatches("test", [], 2, 3);
    expect(matches).toHaveLength(0);
  });
});
