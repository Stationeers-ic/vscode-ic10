// Formatting provider - normalizes IC10 code indentation and whitespace

export interface FormattingOptions {
  insertSpaces: boolean;
  tabSize: number;
}

// Format a single document
export function formatDocument(text: string, options: FormattingOptions): string {
  const lines = text.split("\n");
  const tabSize = options.insertSpaces ? options.tabSize : 4;

  // Pass 1: Parse labels
  const labelToLine = new Map<string, number>();
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].trim().match(/^(\w+)\s*:/);
    if (m) labelToLine.set(m[1], i);
  }

  // Pass 2: Find loops (backward `j` jumps only — not jal, jr, je, etc.)
  const indentLevel = new Array<number>(lines.length).fill(0);
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    const m = trimmed.match(/^j\s+(\S+)/);
    if (!m) continue;
    const target = m[1];
    let targetLine = -1;
    if (labelToLine.has(target)) {
      targetLine = labelToLine.get(target) ?? -1;
    } else if (/^\d+$/.test(target)) {
      targetLine = Number.parseInt(target, 10);
    }
    if (targetLine >= 0 && targetLine < i) {
      // Backward jump = loop. Indent body between target and jump (exclusive).
      for (let j = targetLine + 1; j < i; j++) {
        indentLevel[j]++;
      }
    }
  }

  // Pass 3: Split into blocks by labels
  const blockStarts: number[] = [0];
  for (let i = 1; i < lines.length; i++) {
    if (/^\s*\w+\s*:/.test(lines[i])) {
      blockStarts.push(i);
    }
  }

  // Pass 4: Calculate comment alignment column per block
  // Column = longest instruction part (without comment) + tabSize
  const blockAlign = new Map<number, number>();
  for (let b = 0; b < blockStarts.length; b++) {
    const start = blockStarts[b];
    const end = b + 1 < blockStarts.length ? blockStarts[b + 1] : lines.length;
    let longest = 0;
    for (let i = start; i < end; i++) {
      const trimmed = lines[i].trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const commentIdx = trimmed.indexOf("#");
      if (commentIdx < 0) continue;
      const codePart = trimmed.substring(0, commentIdx).trimEnd();
      const normalized = codePart
        .split(/\s+/)
        .filter((p) => p.length > 0)
        .join(" ");
      if (normalized.length > longest) longest = normalized.length;
    }
    if (longest > 0) {
      blockAlign.set(b, longest + tabSize);
    }
  }

  // Pass 5: Format
  const result: string[] = [];
  let currentBlock = 0;

  for (let i = 0; i < lines.length; i++) {
    if (currentBlock + 1 < blockStarts.length && i >= blockStarts[currentBlock + 1]) {
      currentBlock++;
    }

    const trimmed = lines[i].trimEnd();
    const content = trimmed.trim();

    // Empty lines
    if (content === "") {
      result.push("");
      continue;
    }

    const prefix = "\t".repeat(indentLevel[i]);

    // Comment-only lines
    if (content.startsWith("#")) {
      result.push(`${prefix}${content}`);
      continue;
    }

    // Label lines
    if (/^\w+\s*:/.test(content)) {
      const m = content.match(/^(\w+)\s*:(.*)$/);
      if (m) {
        const afterLabel = m[2].trim();
        if (afterLabel) {
          const align = blockAlign.get(currentBlock) || 0;
          result.push(`${prefix}${m[1]}: ${formatLine(afterLabel, align)}`);
        } else {
          result.push(`${prefix}${m[1]}:`);
        }
      }
      continue;
    }

    // Instruction lines
    const align = blockAlign.get(currentBlock) || 0;
    result.push(`${prefix}${formatLine(content, align)}`);
  }

  // Remove trailing blank lines
  while (result.length > 0 && result[result.length - 1] === "") {
    result.pop();
  }

  return result.join("\n");
}

// Format an instruction line: normalize spaces, align comments
function formatLine(line: string, alignColumn: number): string {
  const commentIdx = line.indexOf("#");
  let code = line;
  let comment = "";

  if (commentIdx >= 0) {
    code = line.substring(0, commentIdx).trimEnd();
    comment = line.substring(commentIdx);
  }

  // Normalize multiple spaces in code to single space
  const parts = code.split(/\s+/).filter((p) => p.length > 0);
  const formattedCode = parts.join(" ");

  if (comment) {
    // Normalize: # followed by 1 space
    const commentText = comment.substring(1).trim();
    const normalizedComment = commentText ? `# ${commentText}` : "#";

    if (alignColumn > 0) {
      const padding = Math.max(1, alignColumn - formattedCode.length);
      return `${formattedCode}${" ".repeat(padding)}${normalizedComment}`;
    }
    return `${formattedCode} ${normalizedComment}`;
  }

  return formattedCode;
}

// Format a range within a document
export function formatDocumentRange(
  text: string,
  _startLine: number,
  _endLine: number,
  options: FormattingOptions,
): string {
  // Format the entire document for consistency (loops/blocks need full context)
  return formatDocument(text, options);
}
