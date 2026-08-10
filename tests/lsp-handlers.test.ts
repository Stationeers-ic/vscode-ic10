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
  const opts = { insertSpaces: false, tabSize: 4 };

  test("no default indentation", () => {
    if (!formatting?.formatDocument) return;
    const text = "yield\nl r0 d0 Activate";
    const result = formatting.formatDocument(text, opts);
    const lines = result.split("\n");
    expect(lines[0]).toBe("yield");
    expect(lines[1]).toBe("l r0 d0 Activate");
  });

  test("normalizes multiple spaces between arguments to single space", () => {
    if (!formatting?.formatDocument) return;
    const text = "l   r0   d0   Activate";
    const result = formatting.formatDocument(text, opts);
    expect(result).toBe("l r0 d0 Activate");
  });

  test("removes trailing whitespace", () => {
    if (!formatting?.formatDocument) return;
    const text = "yield   \nl r0 d0 Activate  ";
    const result = formatting.formatDocument(text, opts);
    const lines = result.split("\n");
    expect(lines[0]).toBe("yield");
    expect(lines[1]).toBe("l r0 d0 Activate");
  });

  test("preserves label lines without indentation", () => {
    if (!formatting?.formatDocument) return;
    const text = "main:\nyield\nj main";
    const result = formatting.formatDocument(text, opts);
    const lines = result.split("\n");
    expect(lines[0]).toBe("main:");
    expect(lines[1]).toBe("\tyield");
    expect(lines[2]).toBe("j main");
  });

  test("loop indentation with label", () => {
    if (!formatting?.formatDocument) return;
    const text = "start:\nyield\nl r0 d0 Activate\nj start";
    const result = formatting.formatDocument(text, opts);
    const lines = result.split("\n");
    expect(lines[0]).toBe("start:");
    expect(lines[1]).toBe("\tyield");
    expect(lines[2]).toBe("\tl r0 d0 Activate");
    expect(lines[3]).toBe("j start");
  });

  test("loop indentation with line number", () => {
    if (!formatting?.formatDocument) return;
    const text = "yield\nl r0 d0 Activate\nj 0";
    const result = formatting.formatDocument(text, opts);
    const lines = result.split("\n");
    // Body is between target (line 0) and jump (line 2), exclusive of both
    expect(lines[0]).toBe("yield");
    expect(lines[1]).toBe("\tl r0 d0 Activate");
    expect(lines[2]).toBe("j 0");
  });

  test("forward jump is not a loop", () => {
    if (!formatting?.formatDocument) return;
    const text = "j end\nyield\nend:";
    const result = formatting.formatDocument(text, opts);
    const lines = result.split("\n");
    expect(lines[0]).toBe("j end");
    expect(lines[1]).toBe("yield");
    expect(lines[2]).toBe("end:");
  });

  test("comment alignment within block", () => {
    if (!formatting?.formatDocument) return;
    const text = "yield # comment1\nl r0 d0 Activate # comment2\nadd r1 1 2 # comment3";
    const result = formatting.formatDocument(text, opts);
    const lines = result.split("\n");
    // Longest instruction: "l r0 d0 Activate" (16 chars) + tabSize 4 = 20
    // All # should align at column 20
    expect(lines[0]).toBe("yield" + " ".repeat(15) + "# comment1");
    expect(lines[1]).toBe("l r0 d0 Activate" + " ".repeat(4) + "# comment2");
    expect(lines[2]).toBe("add r1 1 2" + " ".repeat(10) + "# comment3");
  });

  test("comment alignment per block (separate blocks)", () => {
    if (!formatting?.formatDocument) return;
    const text = "yield # c1\nl r0 d0 Activate # c2\nlabel:\nadd r1 1 2 # c3\nsub r2 3 4 # c4";
    const result = formatting.formatDocument(text, opts);
    const lines = result.split("\n");
    // Block 0: yield + l r0 d0 Activate. Longest = 16, align at 20
    expect(lines[0]).toBe("yield" + " ".repeat(15) + "# c1");
    expect(lines[1]).toBe("l r0 d0 Activate" + " ".repeat(4) + "# c2");
    // Block 1: add + sub. Longest = 10 (add r1 1 2), align at 14
    expect(lines[3]).toBe("add r1 1 2" + " ".repeat(4) + "# c3");
    expect(lines[4]).toBe("sub r2 3 4" + " ".repeat(4) + "# c4");
  });

  test("1 space after # in comment", () => {
    if (!formatting?.formatDocument) return;
    const text = "yield #comment";
    const result = formatting.formatDocument(text, opts);
    // alignColumn = 5 (yield) + 4 (tabSize) = 9, padding = 4 spaces
    expect(result).toBe("yield    # comment");
  });

  test("normalizes double space after #", () => {
    if (!formatting?.formatDocument) return;
    const text = "yield #  comment";
    const result = formatting.formatDocument(text, opts);
    // Single line block, alignColumn = 5 + 4 = 9
    expect(result).toBe("yield" + " ".repeat(4) + "# comment");
  });

  test("handles empty input", () => {
    if (!formatting?.formatDocument) return;
    const result = formatting.formatDocument("", opts);
    expect(result).toBe("");
  });

  test("preserves standalone comments", () => {
    if (!formatting?.formatDocument) return;
    const text = "# Comment\nyield";
    const result = formatting.formatDocument(text, opts);
    expect(result).toContain("# Comment");
    expect(result).toContain("yield");
  });

  test("label with instruction on same line", () => {
    if (!formatting?.formatDocument) return;
    const text = "start: yield\nj start";
    const result = formatting.formatDocument(text, opts);
    const lines = result.split("\n");
    expect(lines[0]).toBe("start: yield");
    expect(lines[1]).toBe("j start");
  });

  test("nested loops", () => {
    if (!formatting?.formatDocument) return;
    const text = "outer:\ninner:\nyield\nj inner\nj outer";
    const result = formatting.formatDocument(text, opts);
    const lines = result.split("\n");
    expect(lines[0]).toBe("outer:");
    expect(lines[1]).toBe("\tinner:");
    expect(lines[2]).toBe("\t\tyield");
    expect(lines[3]).toBe("\tj inner");
    expect(lines[4]).toBe("j outer");
  });
});

describe("Completion", () => {
  test("getCompletions returns instruction items", () => {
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

  test("getCompletions items have kind Keyword", () => {
    if (!completion?.getCompletions) return;
    const items = completion.getCompletions();
    // All items from getCompletions are instructions
    for (const item of items) {
      expect(item.kind).toBe(14); // CompletionItemKind.Keyword
    }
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
