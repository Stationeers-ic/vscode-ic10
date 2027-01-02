import { describe, expect, test } from "bun:test";
import { TextDocument } from "vscode-languageserver-textdocument";
import { TextDocuments } from "vscode-languageserver/node";

import { getCodeActions } from "../src/lsp/code-actions";
import { createCompletionHandler } from "../src/lsp/completion";
import { toDiagnostics } from "../src/lsp/diagnostics";
import { buildDocumentSymbols } from "../src/lsp/document-symbols";
import { formatDocument } from "../src/lsp/formatting";
import { createHoverHandler } from "../src/lsp/hover";
import type { AnalyzeResult } from "../src/lsp/ic10-analyzer";
import { buildSemanticTokens } from "../src/lsp/semantic-tokens";
import { sanitizeDocumentSymbols } from "../src/lsp/sanitize-symbols";
import {
  findAllReferencesWithDefinition,
  findCloseMatches,
  findSymbolSpanAtPosition,
  getWordAtPosition,
  levenshtein,
  resolveSymbolAtPosition,
} from "../src/lsp/symbols";

const emptyAnalysis = (overrides: Partial<AnalyzeResult> = {}): AnalyzeResult => ({
  aliases: {},
  labels: {},
  defines: {},
  errors: [],
  ...overrides,
});

function assertContains(range: { start: { line: number; character: number }; end: { line: number; character: number } }, inner: typeof range) {
  expect(range.start.line < inner.start.line || (range.start.line === inner.start.line && range.start.character <= inner.start.character)).toBe(true);
  expect(range.end.line > inner.end.line || (range.end.line === inner.end.line && range.end.character >= inner.end.character)).toBe(true);
}

describe("Symbol resolution and role-aware rename", () => {
  test("getWordAtPosition finds word and returns null on whitespace", () => {
    const text = "alias Sensor d0\nl r0 Sensor Activate";
    expect(getWordAtPosition(text, 1, 7)).toBe("Sensor");
    expect(getWordAtPosition("   \n", 0, 1)).toBeNull();
  });

  test("resolves alias references on l arg1 and arg3 but skips LogicType.Temperature, comments, strings and wrong case", () => {
    const text = [
      "alias Temperature r13",
      "l Temperature Pipe Temperature",
      "l r0 LogicType.Temperature",
      "l r0 LogicType . Temperature",
      'sbn HASH("Temperature") r0 On r1',
      "move r0 Temperature # Temperature",
      "move r0 temperature",
    ].join("\n");
    const analysis = emptyAnalysis({ aliases: { Temperature: "r13" } });

    expect(resolveSymbolAtPosition(text, 1, 5, analysis)).toMatchObject({ name: "Temperature", kind: "alias", definitionLine: 0 });
    expect(resolveSymbolAtPosition(text, 1, 22, analysis)).toMatchObject({ name: "Temperature", kind: "alias" });
    expect(resolveSymbolAtPosition(text, 2, 18, analysis)).toBeNull(); // suffix after dot
    expect(resolveSymbolAtPosition(text, 0, 2, analysis)).toBeNull(); // opcode token

    const symbol = resolveSymbolAtPosition(text, 1, 5, analysis)!;
    const refs = findAllReferencesWithDefinition(text, analysis, symbol);
    expect(refs).toEqual([
      { line: 0, startChar: 6, endChar: 17 },
      { line: 1, startChar: 2, endChar: 13 },
      { line: 1, startChar: 19, endChar: 30 },
      { line: 5, startChar: 8, endChar: 19 },
    ]);

    const editText = text.split("\n");
    for (const ref of [...refs].reverse()) {
      const line = editText[ref.line];
      editText[ref.line] = line.slice(0, ref.startChar) + "PipeTemp" + line.slice(ref.endChar);
    }
    const edited = editText.join("\n");
    expect(edited).toContain("LogicType.Temperature");
    expect(edited).toContain("LogicType . Temperature");
    expect(edited).toContain('HASH("Temperature")');
    expect(edited).toContain("# Temperature");
    expect(edited).toContain("move r0 temperature");
    expect(findSymbolSpanAtPosition(text, 2, 18)).toBeNull();
    expect(findSymbolSpanAtPosition(text, 1, 5)).toEqual({ start: 2, end: 13 });
  });

  test("keeps label references separate from variable/alias references of the same name", () => {
    const text = ["loop:", "yield", "j loop", "alias loop r2", "move r0 loop"].join("\n");
    const analysis = emptyAnalysis({ labels: { loop: 0 }, aliases: { loop: "r2" } });

    const labelSymbol = resolveSymbolAtPosition(text, 2, 4, analysis);
    expect(labelSymbol).toMatchObject({ name: "loop", kind: "label" });
    expect(findAllReferencesWithDefinition(text, analysis, labelSymbol!)).toEqual([
      { line: 0, startChar: 0, endChar: 4 },
      { line: 2, startChar: 2, endChar: 6 },
    ]);

    const aliasSymbol = resolveSymbolAtPosition(text, 4, 10, analysis);
    expect(aliasSymbol).toMatchObject({ name: "loop", kind: "alias" });
    expect(findAllReferencesWithDefinition(text, analysis, aliasSymbol!)).toEqual([
      { line: 3, startChar: 6, endChar: 10 },
      { line: 4, startChar: 8, endChar: 12 },
    ]);
  });

  test("resolves label jumpTarget references and define references by kind", () => {
    const text = ["define Limit 5", "loop:", "move r0 Limit", "beq r0 Limit loop", "j loop"].join("\n");
    const analysis = emptyAnalysis({ defines: { Limit: "5" }, labels: { loop: 1 } });

    const defineSym = resolveSymbolAtPosition(text, 2, 10, analysis);
    expect(defineSym).toMatchObject({ kind: "define", name: "Limit", definitionLine: 0 });
    const defineRefs = findAllReferencesWithDefinition(text, analysis, defineSym!);
    expect(defineRefs.map((r) => r.line)).toEqual([0, 2, 3]);

    const labelSym = resolveSymbolAtPosition(text, 3, 16, analysis);
    expect(labelSym).toMatchObject({ kind: "label", name: "loop" });
    expect(findAllReferencesWithDefinition(text, analysis, labelSym!).map((r) => r.line)).toEqual([1, 3, 4]);
  });

  test("levenshtein and findCloseMatches behave exactly", () => {
    expect(levenshtein("abc", "abc")).toBe(0);
    expect(levenshtein("abc", "ab")).toBe(1);
    expect(levenshtein("abc", "xyz")).toBe(3);
    expect(findCloseMatches("addd", ["add", "sub", "mul"], 2, 3)).toContain("add");
    expect(findCloseMatches("xyz", ["add", "sub"], 1, 3)).toEqual([]);
  });
});

describe("Document symbols containment", () => {
  test("ignores stale label positions and never falls back to line 0 for missing names", () => {
    const text = "alias Real d0\nx:\nyield\n";
    const stale = emptyAnalysis({
      labels: { myVeryLongLabelName: 1, "weird[.*": 0 },
      aliases: { Real: "d0", "ghost(alias)": "r1", "no[match": "r2" },
      defines: { "def[": "10" },
    });

    const symbols = buildDocumentSymbols(text, stale);
    expect(symbols).toHaveLength(2);
    expect(symbols.some((s) => s.name.includes("myVeryLongLabelName"))).toBe(false);
    expect(symbols.some((s) => s.name.includes("ghost"))).toBe(false);
    for (const symbol of symbols) {
      assertContains(symbol.range, symbol.selectionRange);
    }

    const labelSymbol = symbols.find((s) => s.name === "x:")!;
    expect(labelSymbol.range.start.line).toBe(1);
    expect(labelSymbol.selectionRange).toEqual({
      start: { line: 1, character: 0 },
      end: { line: 1, character: 1 },
    });
    expect(labelSymbol.range.end.line).toBe(3);
    expect(labelSymbol.range.end.character).toBe(0);
  });

  test("uses body line length for multi-line label range.end and works without analysis", () => {
    const text = "a:\n  move r12 d5 Temperature\nend:";
    const symbols = buildDocumentSymbols(text);
    const label = symbols.find((s) => s.name === "a:")!;
    expect(label.range.end).toEqual({ line: 1, character: "  move r12 d5 Temperature".length });
    assertContains(label.range, label.selectionRange);

    const aliasText = "alias Valve d0\nalias Re[.*x r1";
    const aliasSymbols = buildDocumentSymbols(aliasText);
    expect(aliasSymbols).toHaveLength(2);
    expect(aliasSymbols[1].selectionRange).toEqual({ start: { line: 1, character: 6 }, end: { line: 1, character: 12 } });
  });
});

describe("Document symbol sanitizer", () => {
  test("expands range to cover non-contained selectionRange, orders ranges, and sanitizes children recursively", () => {
    const input = [
      {
        name: "parent",
        range: { start: { line: 5, character: 2 }, end: { line: 5, character: 10 } },
        selectionRange: { start: { line: 4, character: 8 }, end: { line: 4, character: 2 } },
        children: [
          {
            name: "child",
            range: { start: { line: 6, character: 0 }, end: { line: 6, character: 4 } },
            selectionRange: { start: { line: 9, character: 0 }, end: { line: 9, character: 3 } },
          },
        ],
      },
      { name: "no-range", range: undefined },
    ];

    const out = sanitizeDocumentSymbols(input);
    expect(out).toHaveLength(1);
    const parent = out[0];
    assertContains(parent.range, parent.selectionRange);
    expect(parent.range.start).toEqual({ line: 4, character: 2 });
    expect(parent.children).toHaveLength(1);
    assertContains(parent.children[0].range, parent.children[0].selectionRange);
    expect(parent.children[0].range.end).toEqual({ line: 9, character: 3 });

    const infoOut = sanitizeDocumentSymbols([
      { name: "s", location: { uri: "file:///a", range: { start: { line: 3, character: 5 }, end: { line: 3, character: 1 } } } },
    ]);
    expect(infoOut).toHaveLength(1);
    expect(infoOut[0].location.range.end.character).toBe(5);
  });
});

describe("Completion and hover handlers pass through shared raw providers", () => {
  function mockDocuments(text: string) {
    const doc = TextDocument.create("file:///test.ic10", "ic10", 1, text);
    return { get: (uri: string) => (uri === doc.uri ? doc : undefined) } as unknown as TextDocuments<TextDocument>;
  }

  test("l argument gives registers and ls slot position gives LogicSlotType items", () => {
    const completion = createCompletionHandler(mockDocuments("l "), () => undefined, () => "en");
    const items = completion({ textDocument: { uri: "file:///test.ic10" }, position: { line: 0, character: 2 } } as any);
    const labels = items.map((i) => i.label);
    expect(labels).toContain("r0");
    expect(labels).toContain("r17");

    const slotCompletion = createCompletionHandler(mockDocuments("ls r0 d0 0 "), () => undefined, () => "en");
    const slotItems = slotCompletion({
      textDocument: { uri: "file:///test.ic10" },
      position: { line: 0, character: 11 },
    } as any);
    expect(slotItems.map((i) => i.label)).toContain("Charge");
  });

  test("hover handler returns instruction documentation", () => {
    const hover = createHoverHandler(mockDocuments("move r0 r1"), () => undefined, () => "en");
    const result = hover({ textDocument: { uri: "file:///test.ic10" }, position: { line: 0, character: 1 } } as any);
    expect(result).not.toBeNull();
    expect(JSON.stringify(result?.contents)).toContain("move");
  });
});

describe("Semantic tokens, formatting and code actions modules", () => {
  test("buildSemanticTokens returns ordered 5-tuple data", () => {
    const result = buildSemanticTokens("move r0 r1", emptyAnalysis());
    expect(result.data.length % 5).toBe(0);
    expect(result.data.length).toBeGreaterThan(0);
  });

  test("toDiagnostics produces publishable diagnostic list", () => {
    const list = toDiagnostics(
      [{ line: 0, start: 0, length: 4, message: "Bad", severity: "error", code: "E" }],
      "bad!",
    );
    expect(list).toHaveLength(1);
  });

  test("formatDocument formatting rules", () => {
    const opts = { insertSpaces: false, tabSize: 4 };
    expect(formatDocument("yield\nl r0 d0 Activate", opts)).toBe("yield\nl r0 d0 Activate");
    expect(formatDocument("l   r0   d0   Activate", opts)).toBe("l r0 d0 Activate");
    expect(formatDocument("main:\nyield\nj main", opts)).toBe("main:\n\tyield\nj main");
    expect(formatDocument("", opts)).toBe("");
  });

  test("getCodeActions returns empty for no diagnostics", () => {
    const mockDoc = { getText: () => "yield" } as any;
    expect(getCodeActions(mockDoc, [], emptyAnalysis())).toEqual([]);
  });
});
