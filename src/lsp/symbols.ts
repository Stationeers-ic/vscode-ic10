import type { AnalyzeResult } from "./ic10-analyzer";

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

// Find the word at a given position in text
export function getWordAtPosition(text: string, line: number, character: number): string | null {
  const lines = text.split("\n");
  if (line < 0 || line >= lines.length) return null;

  const lineText = lines[line];
  if (character < 0 || character >= lineText.length) return null;

  let start = character;
  let end = character;

  while (start > 0 && /[a-zA-Z0-9_]/.test(lineText[start - 1])) {
    start--;
  }

  while (end < lineText.length && /[a-zA-Z0-9_]/.test(lineText[end])) {
    end++;
  }

  if (start === end) return null;
  return lineText.substring(start, end);
}

// Get word range at position
export function getWordRangeAtPosition(
  text: string,
  line: number,
  character: number,
): { start: number; end: number } | null {
  const lines = text.split("\n");
  if (line < 0 || line >= lines.length) return null;

  const lineText = lines[line];
  if (character < 0 || character >= lineText.length) return null;

  let start = character;
  let end = character;

  while (start > 0 && /[a-zA-Z0-9_]/.test(lineText[start - 1])) {
    start--;
  }

  while (end < lineText.length && /[a-zA-Z0-9_]/.test(lineText[end])) {
    end++;
  }

  if (start === end) return null;
  return { start, end };
}

// Resolve what symbol is at the cursor position
export function resolveSymbolAtPosition(
  text: string,
  line: number,
  character: number,
  analysis: AnalyzeResult,
): ResolvedSymbol | null {
  const word = getWordAtPosition(text, line, character);
  if (!word) return null;

  const wordLower = word.toLowerCase();

  // Check aliases (case-insensitive)
  for (const [name, _value] of Object.entries(analysis.aliases)) {
    if (name.toLowerCase() === wordLower) {
      const defLine = findAliasDefinitionLine(text, name);
      return { name, kind: "alias", definitionLine: defLine };
    }
  }

  // Check defines (case-insensitive)
  for (const [name, _value] of Object.entries(analysis.defines)) {
    if (name.toLowerCase() === wordLower) {
      const defLine = findDefineDefinitionLine(text, name);
      return { name, kind: "define", definitionLine: defLine };
    }
  }

  // Check labels (case-insensitive)
  for (const [name, lineNum] of Object.entries(analysis.labels)) {
    if (name.toLowerCase() === wordLower) {
      return { name, kind: "label", definitionLine: lineNum };
    }
  }

  return null;
}

// Find the line where an alias is defined
function findAliasDefinitionLine(text: string, aliasName: string): number {
  const lines = text.split("\n");
  const pattern = new RegExp(`^\\s*alias\\s+${escapeRegex(aliasName)}\\s+`, "i");
  for (let i = 0; i < lines.length; i++) {
    if (pattern.test(lines[i])) {
      return i;
    }
  }
  return 0;
}

// Find the line where a define is defined
function findDefineDefinitionLine(text: string, defineName: string): number {
  const lines = text.split("\n");
  const pattern = new RegExp(`^\\s*define\\s+${escapeRegex(defineName)}\\s+`, "i");
  for (let i = 0; i < lines.length; i++) {
    if (pattern.test(lines[i])) {
      return i;
    }
  }
  return 0;
}

// Find all references to a symbol in the document
export function findAllReferences(
  text: string,
  symbolName: string,
  kind: "alias" | "define" | "label",
): SymbolLocation[] {
  const lines = text.split("\n");
  const locations: SymbolLocation[] = [];
  const pattern = new RegExp(`\\b${escapeRegex(symbolName)}\\b`, "gi");

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    // Skip comment lines
    if (/^\s*#/.test(line)) continue;

    pattern.lastIndex = 0;
    for (let match = pattern.exec(line); match !== null; match = pattern.exec(line)) {
      // For labels, skip the definition line (name followed by colon)
      if (kind === "label") {
        const afterMatch = line.substring(match.index + match[0].length).trim();
        if (afterMatch.startsWith(":") && match.index === line.indexOf(match[0])) {
          // Check if this is the label definition (at start of line, possibly with whitespace)
          const beforeMatch = line.substring(0, match.index).trim();
          if (beforeMatch === "") {
            continue; // This is the definition line
          }
        }
      }

      // For aliases/defines, skip the definition line
      if (kind === "alias" || kind === "define") {
        const beforeMatch = line.substring(0, match.index).trim();
        if (beforeMatch.toLowerCase() === kind || beforeMatch === "") {
          const lineTrimmed = line.trim();
          if (lineTrimmed.toLowerCase().startsWith(`${kind} `)) {
            continue;
          }
        }
      }

      locations.push({
        line: i,
        startChar: match.index,
        endChar: match.index + match[0].length,
      });
    }
  }

  return locations;
}

// Find all references INCLUDING definition
export function findAllReferencesWithDefinition(
  text: string,
  symbolName: string,
  _kind: "alias" | "define" | "label",
): SymbolLocation[] {
  const lines = text.split("\n");
  const locations: SymbolLocation[] = [];
  const pattern = new RegExp(`\\b${escapeRegex(symbolName)}\\b`, "gi");

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*#/.test(line)) continue;

    pattern.lastIndex = 0;
    for (let match = pattern.exec(line); match !== null; match = pattern.exec(line)) {
      locations.push({
        line: i,
        startChar: match.index,
        endChar: match.index + match[0].length,
      });
    }
  }

  return locations;
}

// Escape string for use in regex
function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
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
