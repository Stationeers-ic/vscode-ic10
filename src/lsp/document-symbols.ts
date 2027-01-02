// Pure document symbol builder - derives all positions from current text so stale analysis cannot break containment.
import { type DocumentSymbol, SymbolKind } from "vscode-languageserver/node";

import type { AnalyzeResult } from "./ic10-analyzer";
import { parseCodeLine } from "./line-tokens";

interface Position {
  line: number;
  character: number;
}

function comparePositions(a: Position, b: Position): number {
  return a.line !== b.line ? a.line - b.line : a.character - b.character;
}

export function findSymbolEndLine(lines: string[], startLine: number): number {
  for (let i = startLine + 1; i < lines.length; i++) {
    if (parseCodeLine(lines[i]).label) return i - 1;
  }
  return Math.max(startLine, lines.length - 1);
}

function hasOwn(record: object | undefined, key: string): boolean {
  return record !== undefined && Object.prototype.hasOwnProperty.call(record, key);
}

export function buildDocumentSymbols(text: string, analysis?: AnalyzeResult): DocumentSymbol[] {
  const lines = text.split("\n");
  const symbols: DocumentSymbol[] = [];

  for (let line = 0; line < lines.length; line++) {
    const parsed = parseCodeLine(lines[line]);
    const lineLength = lines[line].length;

    if (parsed.label) {
      const { name, start, end } = parsed.label;
      const endLine = Math.min(lines.length - 1, Math.max(line, findSymbolEndLine(lines, line)));
      let rangeEnd: Position = { line: endLine, character: lines[endLine]?.length ?? 0 };
      const selStart: Position = { line, character: start };
      const selEnd: Position = { line, character: end };
      if (comparePositions(rangeEnd, selEnd) < 0) rangeEnd = selEnd;

      symbols.push({
        name: `${name}:`,
        kind: SymbolKind.Function,
        range: { start: { line, character: 0 }, end: rangeEnd },
        selectionRange: { start: selStart, end: selEnd },
      });
      continue;
    }

    const instruction = parsed.instruction?.name;
    if ((instruction !== "alias" && instruction !== "define") || !parsed.operands[0]) continue;

    const nameToken = parsed.operands[0];
    const name = nameToken.text;
    if (instruction === "alias" && (name === "sp" || name === "ra")) continue;

    const target = parsed.operands[1]?.text ?? "";
    const displayValue =
      instruction === "alias"
        ? hasOwn(analysis?.aliases, name)
          ? analysis!.aliases[name]
          : target
        : hasOwn(analysis?.defines, name)
          ? analysis!.defines[name]
          : target;

    const selectionRange = {
      start: { line, character: nameToken.start },
      end: { line, character: nameToken.end },
    };
    const fullEnd = { line, character: Math.max(lineLength, nameToken.end) };

    symbols.push({
      name: instruction === "alias" ? `${name} → ${displayValue}` : `${name} = ${displayValue}`,
      kind: instruction === "alias" ? SymbolKind.Variable : SymbolKind.Constant,
      range: { start: { line, character: 0 }, end: fullEnd },
      selectionRange,
    });
  }

  return symbols;
}
