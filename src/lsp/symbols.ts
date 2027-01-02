import type { AnalyzeResult } from "./ic10-analyzer";
import { getInstructionArgCalcs, getInstructionArgRules } from "./instruction-rules";
import { identifierSpanAt, type OperandToken, parseCodeLine, type ParsedCodeLine } from "./line-tokens";

export interface SymbolLocation {
  line: number;
  startChar: number;
  endChar: number;
}

export interface ResolvedSymbol {
  name: string;
  kind: "alias" | "define" | "label";
  definitionLine: number;
}

export type SymbolKind = ResolvedSymbol["kind"];

function hasOwn(record: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(record, key);
}

export function getWordAtPosition(text: string, line: number, character: number): string | null {
  const lines = text.split("\n");
  if (line < 0 || line >= lines.length) return null;
  return identifierSpanAt(lines[line], character)?.text ?? null;
}

interface CodeContext {
  parsed: ParsedCodeLine;
  operandIndex: number; // -1 when not on an operand
}

function findCodeContext(lineText: string, character: number): CodeContext | null {
  const parsed = parseCodeLine(lineText);
  if (parsed.label && character >= parsed.label.start && character <= parsed.label.end) {
    return { parsed, operandIndex: -2 }; // label declaration identifier
  }

  const instr = parsed.instruction;
  if (instr && character >= instr.start && character < instr.end) {
    return null; // opcode token is not a rename/reference symbol
  }

  for (let i = 0; i < parsed.operands.length; i++) {
    const op = parsed.operands[i];
    if (character >= op.start && (character < op.end || (character === op.end && op.end === lineText.length))) {
      return { parsed, operandIndex: i };
    }
  }
  return null;
}

// Can a symbol of `kind` named `symbolName` appear at operand index `operandIndex` on this line?
function canReferenceAtOperand(parsed: ParsedCodeLine, operandIndex: number, kind: SymbolKind): boolean {
  const op = parsed.operands[operandIndex];
  if (!op || op.afterDot || op.text.includes('"')) return false;

  const instruction = parsed.instruction?.name;
  if (!instruction) return false;

  if (instruction === "alias" || instruction === "define") {
    return false; // declarations handled separately; targets are values, not symbol references
  }

  const rule = getInstructionArgRules(instruction)[operandIndex];
  if (!rule) return false;

  if (kind === "alias") return rule.canBeAlias;
  if (kind === "define") return rule.canBeDefine || rule.canBeConst;

  const calcs = getInstructionArgCalcs(instruction);
  return calcs[operandIndex] === "jumpTarget";
}

function isDeclarationToken(parsed: ParsedCodeLine, operandIndex: number, kind: SymbolKind, name: string): boolean {
  if (kind === "label") {
    return parsed.label !== null && operandIndex === -2 && parsed.label.name === name;
  }
  if (operandIndex !== 0) return false;
  const instruction = parsed.instruction?.name;
  const op: OperandToken | undefined = parsed.operands[0];
  if (!op || op.text !== name || op.afterDot) return false;
  return (kind === "alias" && instruction === "alias") || (kind === "define" && instruction === "define");
}

function kindMatchesAnalysis(analysis: AnalyzeResult, kind: SymbolKind, name: string): boolean {
  if (kind === "alias") return hasOwn(analysis.aliases, name);
  if (kind === "define") return hasOwn(analysis.defines, name);
  return hasOwn(analysis.labels, name);
}

// Find declaration line for a symbol from current text (never falls back to 0 when absent).
export function findSymbolDeclarationLine(text: string, kind: SymbolKind, name: string): number {
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const parsed = parseCodeLine(lines[i]);
    if (isDeclarationToken(parsed, kind === "label" ? -2 : 0, kind, name)) return i;
  }
  return -1;
}

export function resolveSymbolAtPosition(
  text: string,
  line: number,
  character: number,
  analysis: AnalyzeResult,
): ResolvedSymbol | null {
  const lines = text.split("\n");
  if (line < 0 || line >= lines.length || character < 0 || character > lines[line].length) return null;

  const context = findCodeContext(lines[line], character);
  if (!context || context.operandIndex === -1) return null;

  if (context.operandIndex === -2 && context.parsed.label) {
    const name = context.parsed.label.name;
    if (kindMatchesAnalysis(analysis, "label", name)) {
      const defLine = analysis.labels[name];
      return {
        name,
        kind: "label",
        definitionLine: typeof defLine === "number" && Number.isFinite(defLine) ? defLine : line,
      };
    }
    return null;
  }

  const token = context.parsed.operands[context.operandIndex];
  if (!token || token.afterDot || token.text.includes('"')) return null;
  const name = token.text;

  // Declaration positions resolve directly to their declaration kind.
  for (const kind of ["alias", "define", "label"] as const) {
    if (
      isDeclarationToken(context.parsed, context.operandIndex, kind, name) &&
      kindMatchesAnalysis(analysis, kind, name)
    ) {
      const defLine = findSymbolDeclarationLine(text, kind, name);
      return { name, kind, definitionLine: defLine >= 0 ? defLine : line };
    }
  }

  // Operand positions: check allowed symbol kinds in emulator substitution order.
  // chip.defines holds one entry per name, so kinds are normally disjoint; deterministic order if overlap.
  const instruction = context.parsed.instruction?.name;
  const calcs = instruction ? getInstructionArgCalcs(instruction) : [];
  const orderedKinds: SymbolKind[] =
    calcs[context.operandIndex] === "jumpTarget" ? ["label", "alias", "define"] : ["alias", "define", "label"];

  for (const kind of orderedKinds) {
    if (!kindMatchesAnalysis(analysis, kind, name)) continue;
    if (!canReferenceAtOperand(context.parsed, context.operandIndex, kind)) continue;
    const defLine = kind === "label" ? analysis.labels[name] : findSymbolDeclarationLine(text, kind, name);
    return {
      name,
      kind,
      definitionLine: typeof defLine === "number" && Number.isFinite(defLine) && defLine >= 0 ? defLine : line,
    };
  }

  return null;
}

// Token span for prepareRename at cursor position (only if resolvable symbol is there).
export function findSymbolSpanAtPosition(
  text: string,
  line: number,
  character: number,
): { start: number; end: number } | null {
  const lines = text.split("\n");
  if (line < 0 || line >= lines.length) return null;
  const lineText = lines[line];
  const context = findCodeContext(lineText, character);
  if (!context || context.operandIndex === -1) return null;
  if (context.operandIndex === -2 && context.parsed.label) {
    return { start: context.parsed.label.start, end: context.parsed.label.end };
  }
  const op = context.parsed.operands[context.operandIndex];
  if (!op || op.afterDot) return null;
  // Match exact identifier token inside operand span.
  const span = identifierSpanAt(lineText, character);
  if (!span || span.text !== op.text) return null;
  return { start: span.start, end: span.end };
}

export function findAllReferencesWithDefinition(
  text: string,
  analysisOrName: AnalyzeResult | string,
  symbolOrKind: ResolvedSymbol | SymbolKind,
): SymbolLocation[] {
  let symbol: ResolvedSymbol;
  let analysis: AnalyzeResult | undefined;

  if (typeof analysisOrName === "string" && typeof symbolOrKind === "string") {
    // Legacy overload: (text, name, kind) - derive positions from text declarations only.
    symbol = { name: analysisOrName, kind: symbolOrKind, definitionLine: -1 };
  } else if (typeof analysisOrName === "object" && typeof symbolOrKind === "object") {
    analysis = analysisOrName;
    symbol = symbolOrKind;
  } else {
    return [];
  }

  const lines = text.split("\n");
  const locations: SymbolLocation[] = [];

  for (let line = 0; line < lines.length; line++) {
    const lineText = lines[line];
    const parsed = parseCodeLine(lineText);

    // Label declaration
    if (symbol.kind === "label" && parsed.label && parsed.label.name === symbol.name) {
      locations.push({ line, startChar: parsed.label.start, endChar: parsed.label.end });
    }

    for (let i = 0; i < parsed.operands.length; i++) {
      const op = parsed.operands[i];
      if (op.text !== symbol.name) continue;
      if (isDeclarationToken(parsed, i, symbol.kind, symbol.name)) {
        locations.push({ line, startChar: op.start, endChar: op.end });
        continue;
      }
      if (!canReferenceAtOperand(parsed, i, symbol.kind)) continue;
      if (analysis) {
        const resolved = resolveSymbolAtPosition(text, line, op.start, analysis);
        if (!resolved || resolved.kind !== symbol.kind || resolved.name !== symbol.name) continue;
      }
      locations.push({ line, startChar: op.start, endChar: op.end });
    }
  }

  return locations;
}

export function findAllReferences(text: string, name: string, kind: SymbolKind): SymbolLocation[] {
  const lines = text.split("\n");
  const locations: SymbolLocation[] = [];
  for (let line = 0; line < lines.length; line++) {
    const parsed = parseCodeLine(lines[line]);
    if (kind === "label" && parsed.label?.name === name) continue;
    for (let i = 0; i < parsed.operands.length; i++) {
      const op = parsed.operands[i];
      if (op.text === name && !isDeclarationToken(parsed, i, kind, name) && canReferenceAtOperand(parsed, i, kind)) {
        locations.push({ line, startChar: op.start, endChar: op.end });
      }
    }
  }
  return locations;
}

// Levenshtein distance for "Did you mean?" suggestions
export function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const d: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));

  for (let i = 0; i <= m; i++) d[i][0] = i;
  for (let j = 0; j <= n; j++) d[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
    }
  }

  return d[m][n];
}

// Find close matches for a symbol name
export function findCloseMatches(name: string, candidates: string[], maxDistance = 2, maxResults = 3): string[] {
  const nameLower = name.toLowerCase();
  const matches: { name: string; distance: number }[] = [];

  for (const candidate of candidates) {
    const distance = levenshtein(nameLower, candidate.toLowerCase());
    if (distance <= maxDistance && distance > 0) {
      matches.push({ name: candidate, distance });
    }
  }

  return matches
    .sort((a, b) => a.distance - b.distance)
    .slice(0, maxResults)
    .map((m) => m.name);
}

// Used by lightweight fallback symbol scans.
export function scanDeclarationNames(text: string): AnalyzeResult {
  const lines = text.split("\n");
  const aliases: Record<string, string> = {};
  const defines: Record<string, string> = {};
  const labels: Record<string, number> = {};

  for (let i = 0; i < lines.length; i++) {
    const parsed = parseCodeLine(lines[i]);
    if (parsed.label) labels[parsed.label.name] = i;
    if (parsed.instruction?.name === "alias" && parsed.operands[0] && parsed.operands[1]) {
      aliases[parsed.operands[0].text] = parsed.operands[1].text;
    } else if (parsed.instruction?.name === "define" && parsed.operands[0] && parsed.operands[1]) {
      defines[parsed.operands[0].text] = parsed.operands[1].text;
    }
  }

  return { aliases, defines, labels, errors: [] };
}
