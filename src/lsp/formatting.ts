// Formatting provider - normalizes IC10 code indentation and whitespace

export interface FormattingOptions {
  insertSpaces: boolean;
  tabSize: number;
}

// Format a single document
export function formatDocument(text: string, options: FormattingOptions): string {
  const lines = text.split("\n");
  const result: string[] = [];
  const indent = options.insertSpaces ? " ".repeat(options.tabSize) : "\t";

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trimEnd();

    // Skip empty lines but preserve them
    if (trimmed.trim() === "") {
      result.push("");
      continue;
    }

    // Label lines (name:) get no indentation
    if (/^\s*\w+\s*:/.test(line) && !trimmed.trim().startsWith("#")) {
      const labelMatch = trimmed.trim().match(/^(\w+)\s*:(.*)$/);
      if (labelMatch) {
        const afterLabel = labelMatch[2].trim();
        if (afterLabel) {
          // Label with instruction on same line
          result.push(`${labelMatch[1]}: ${formatInstructionLine(afterLabel, indent)}`);
        } else {
          result.push(`${labelMatch[1]}:`);
        }
        continue;
      }
    }

    // Comment-only lines - preserve indentation style
    if (/^\s*#/.test(trimmed)) {
      result.push(trimmed.trimEnd());
      continue;
    }

    // Instruction lines - normalize indentation
    result.push(`${indent}${formatInstructionLine(trimmed.trim(), indent)}`);
  }

  // Remove trailing blank lines
  while (result.length > 0 && result[result.length - 1] === "") {
    result.pop();
  }

  return result.join("\n");
}

// Format an instruction line (normalize spaces between parts)
function formatInstructionLine(line: string, _indent: string): string {
  // Split by comment
  const commentIdx = line.indexOf("#");
  let code = line;
  let comment = "";

  if (commentIdx >= 0) {
    code = line.substring(0, commentIdx).trimEnd();
    comment = line.substring(commentIdx);
  }

  // Normalize multiple spaces in code part to single space
  const parts = code.split(/\s+/).filter((p) => p.length > 0);
  const formattedCode = parts.join(" ");

  if (comment) {
    // Ensure at least 2 spaces before comment
    return `${formattedCode}  ${comment}`;
  }

  return formattedCode;
}

// Format a range within a document
export function formatDocumentRange(
  text: string,
  startLine: number,
  endLine: number,
  options: FormattingOptions,
): string {
  const lines = text.split("\n");
  const result = [...lines];

  for (let i = startLine; i <= endLine && i < lines.length; i++) {
    const formatted = formatDocument(lines[i], options);
    result[i] = formatted;
  }

  return result.join("\n");
}
