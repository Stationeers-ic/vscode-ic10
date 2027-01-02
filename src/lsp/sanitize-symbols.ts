// Pure sanitizer for LSP client document symbols - no runtime or server imports so extension and IcX client can share it.

export interface SymbolPositionLike {
  line: number;
  character: number;
}

export interface SymbolRangeLike {
  start: SymbolPositionLike;
  end: SymbolPositionLike;
}

interface SymbolLike {
  range?: SymbolRangeLike;
  selectionRange?: SymbolRangeLike;
  children?: SymbolLike[];
  location?: { range?: SymbolRangeLike; [key: string]: unknown };
  [key: string]: unknown;
}

function comparePositions(a: SymbolPositionLike, b: SymbolPositionLike): number {
  return a.line !== b.line ? a.line - b.line : a.character - b.character;
}

function normalizeRange(range: SymbolRangeLike): SymbolRangeLike {
  if (comparePositions(range.start, range.end) <= 0) return range;
  return { start: range.end, end: range.start };
}

function isValidRange(range: unknown): range is SymbolRangeLike {
  if (!range || typeof range !== "object") return false;
  const r = range as SymbolRangeLike;
  if (!r.start || !r.end) return false;
  return (
    typeof r.start.line === "number" &&
    typeof r.start.character === "number" &&
    typeof r.end.line === "number" &&
    typeof r.end.character === "number"
  );
}

// Ensures selectionRange is ordered and contained in range (expanding range to their union),
// and sanitizes children recursively. Also tolerates SymbolInformation-shaped items.
export function sanitizeDocumentSymbols(symbols: readonly any[] | null | undefined): any[] {
  if (!Array.isArray(symbols)) return [];
  const result: any[] = [];

  for (const raw of symbols) {
    if (!raw || typeof raw !== "object") continue;
    const item = { ...(raw as SymbolLike) };

    if (item.location && isValidRange(item.location.range)) {
      item.location = { ...item.location, range: normalizeRange(item.location.range) };
      result.push(item);
      continue;
    }

    if (!isValidRange(item.range)) continue;
    let range = normalizeRange(item.range);

    if (isValidRange(item.selectionRange)) {
      const selectionRange = normalizeRange(item.selectionRange);
      item.selectionRange = selectionRange;
      if (comparePositions(range.start, selectionRange.start) > 0) range = { ...range, start: selectionRange.start };
      if (comparePositions(range.end, selectionRange.end) < 0) range = { ...range, end: selectionRange.end };
    } else {
      item.selectionRange = range;
    }

    item.range = range;
    if (Array.isArray(item.children)) {
      item.children = sanitizeDocumentSymbols(item.children);
    }
    result.push(item);
  }

  return result;
}
