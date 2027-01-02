// Pure line tokenization helpers shared by symbols, document symbols and semantic tokens.

export interface OperandToken {
  text: string;
  start: number;
  end: number;
  afterDot: boolean;
}

export interface ParsedCodeLine {
  codeEnd: number;
  commentStart: number;
  label: { name: string; start: number; end: number } | null;
  instruction: { name: string; start: number; end: number } | null;
  operands: OperandToken[];
}

// Find the start of a comment marker outside double-quoted strings (handles \" and \\ escapes).
export function findCommentStart(line: string): number {
  let inQuote = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuote && ch === "\\") {
      i++;
      continue;
    }
    if (ch === '"') {
      inQuote = !inQuote;
    } else if (ch === "#" && !inQuote) {
      return i;
    }
  }
  return -1;
}

export function splitCodeAndComment(line: string): { codeEnd: number; commentStart: number } {
  const commentStart = findCommentStart(line);
  return {
    codeEnd: commentStart === -1 ? line.length : commentStart,
    commentStart,
  };
}

function skipSpaces(line: string, pos: number, limit: number): number {
  let i = pos;
  while (i < limit && /\s/.test(line[i])) i++;
  return i;
}

function precededByDot(line: string, pos: number): boolean {
  let i = pos - 1;
  while (i >= 0 && /\s/.test(line[i])) i--;
  return i >= 0 && line[i] === ".";
}

export function parseCodeLine(line: string): ParsedCodeLine {
  const { codeEnd, commentStart } = splitCodeAndComment(line);
  let cursor = 0;

  let label: ParsedCodeLine["label"] = null;
  const labelMatch = line.slice(0, codeEnd).match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*:/);
  if (labelMatch) {
    const full = labelMatch[0];
    const name = labelMatch[1];
    const leading = full.length - full.trimStart().length;
    const start = leading;
    const end = start + name.length;
    label = { name, start, end };
    const colonPos = full.indexOf(":", end);
    cursor = colonPos >= 0 ? colonPos + 1 : end;
  }

  cursor = skipSpaces(line, cursor, codeEnd);
  let instruction: ParsedCodeLine["instruction"] = null;
  if (cursor < codeEnd && line[cursor] !== ":") {
    const start = cursor;
    while (cursor < codeEnd && !/\s/.test(line[cursor]) && line[cursor] !== ":") cursor++;
    const raw = line.slice(start, cursor);
    if (raw) instruction = { name: raw.toLowerCase(), start, end: cursor };
  }

  const operands: OperandToken[] = [];
  cursor = skipSpaces(line, cursor, codeEnd);
  while (cursor < codeEnd) {
    if (line[cursor] === ":") {
      cursor = skipSpaces(line, cursor + 1, codeEnd);
      continue;
    }
    const start = cursor;
    let parenDepth = 0;
    let inQuote = false;
    while (cursor < codeEnd) {
      const ch = line[cursor];
      if (inQuote) {
        if (ch === "\\") {
          cursor += 2;
          continue;
        }
        if (ch === '"') inQuote = false;
        cursor++;
        continue;
      }
      if (ch === '"') {
        inQuote = true;
        cursor++;
        continue;
      }
      if (ch === "(") {
        parenDepth++;
        cursor++;
        continue;
      }
      if (ch === ")") {
        if (parenDepth === 0) break;
        parenDepth--;
        cursor++;
        continue;
      }
      if (/\s/.test(ch) && parenDepth === 0) break;
      cursor++;
    }
    if (cursor > start) {
      operands.push({
        text: line.slice(start, cursor),
        start,
        end: cursor,
        afterDot: precededByDot(line, start),
      });
    } else {
      cursor++;
    }
    cursor = skipSpaces(line, cursor, codeEnd);
  }

  return { codeEnd, commentStart, label, instruction, operands };
}

// Identifier span (letters, digits, underscore) at or adjacent to character on a single line.
export function identifierSpanAt(line: string, character: number): { start: number; end: number; text: string } | null {
  if (character < 0 || character > line.length) return null;
  const isIdChar = (ch: string | undefined) => ch !== undefined && /[A-Za-z0-9_]/.test(ch);
  const anchor = character < line.length && isIdChar(line[character]) ? character : character - 1;
  if (anchor < 0 || !isIdChar(line[anchor])) return null;

  let start = anchor;
  let end = anchor + 1;
  while (start > 0 && isIdChar(line[start - 1])) start--;
  while (end < line.length && isIdChar(line[end])) end++;
  if (character > end || character < start) return null;
  return { start, end, text: line.slice(start, end) };
}
