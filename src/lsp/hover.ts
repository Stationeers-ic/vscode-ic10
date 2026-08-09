// Hover provider - shows instruction documentation on hover
import { INSTRUCTIONS } from "@stationeers-ic/ic10";
import type { Hover, MarkupContent, TextDocumentPositionParams } from "vscode-languageserver";
import type { TextDocuments } from "vscode-languageserver/node";
import type { TextDocument } from "vscode-languageserver-textdocument";

// Cast INSTRUCTIONS to allow string indexing
const INSTRUCTIONS_MAP = INSTRUCTIONS as Record<string, { name: string; description: string; example: string }>;

// Parse example string to extract argument info
// Example: "add r? a(r?|num) b(r?|num)" → [{ name: "a", types: ["register", "number"] }]
function parseExampleArgs(example: string): { name: string; types: string[] }[] {
  const parts = example.split(/\s+/);
  if (parts.length < 2) return [];

  const args: { name: string; types: string[] }[] = [];

  // Skip instruction name (first part)
  for (let i = 1; i < parts.length; i++) {
    const part = parts[i];
    const match = part.match(/^([a-zA-Z_]\w*)?\((.+)\)$/);

    if (match) {
      // Named argument with types: "a(r?|num)"
      const name = match[1] || `arg${i}`;
      const types = match[2].split("|").map((t) => {
        switch (t) {
          case "r?":
            return "register";
          case "num":
            return "number";
          case "d?":
            return "device";
          case "id":
            return "device id";
          case "str":
            return "string";
          default:
            return t;
        }
      });
      args.push({ name, types });
    } else if (part === "r?") {
      // Plain register
      args.push({ name: `arg${i}`, types: ["register"] });
    } else if (part === "device" || part.startsWith("device")) {
      // Device reference
      args.push({ name: `device`, types: ["device"] });
    } else if (part === "logicType") {
      // Logic type
      args.push({ name: `logic`, types: ["logic type"] });
    } else {
      // Unknown argument
      args.push({ name: part, types: ["value"] });
    }
  }

  return args;
}

// Build hover content for an instruction
function buildInstructionHover(name: string): Hover | null {
  const instr = INSTRUCTIONS_MAP[name.toLowerCase()];
  if (!instr) return null;

  const args = parseExampleArgs(instr.example);

  // Build markdown content
  const lines: string[] = [];

  // Instruction name as header
  lines.push(`**${instr.name}**`);

  // Description
  lines.push("");
  lines.push(instr.description);

  // Syntax
  lines.push("");
  lines.push("```ic10");
  lines.push(instr.example);
  lines.push("```");

  // Arguments
  if (args.length > 0) {
    lines.push("");
    lines.push("**Arguments:**");
    for (const arg of args) {
      lines.push(`- \`${arg.name}\` — ${arg.types.join(" | ")}`);
    }
  }

  const content: MarkupContent = {
    kind: "markdown",
    value: lines.join("\n"),
  };

  return {
    contents: content,
  };
}

// Create hover handler function
export function createHoverHandler(documents: TextDocuments<TextDocument>) {
  return (params: TextDocumentPositionParams): Hover | null => {
    const document = documents.get(params.textDocument.uri);
    if (!document) return null;

    const line = document.getText().split("\n")[params.position.line];
    if (!line) return null;

    // Get the word at cursor position
    const wordRange = getWordAtPosition(line, params.position.character);
    if (!wordRange) return null;

    const word = line.substring(wordRange.start, wordRange.end).toLowerCase();

    // Check if it's an instruction
    return buildInstructionHover(word);
  };
}

// Get word boundaries at position
function getWordAtPosition(line: string, character: number): { start: number; end: number } | null {
  if (character < 0 || character >= line.length) return null;

  // Find word boundaries
  let start = character;
  let end = character;

  while (start > 0 && /[a-zA-Z0-9_]/.test(line[start - 1])) {
    start--;
  }

  while (end < line.length && /[a-zA-Z0-9_]/.test(line[end])) {
    end++;
  }

  if (start === end) return null;

  return { start, end };
}
