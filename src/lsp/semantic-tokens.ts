// Semantic tokens provider - converts analysis results to LSP semantic tokens
// Used for syntax highlighting in VS Code
import { SemanticTokensBuilder } from "vscode-languageserver/node";

import { INSTRUCTION_SET, isDevicePin, isNumber, isRegister, isStringFunction, PROPERTIES_SET } from "./helpers";
import type { AnalyzeResult } from "./ic10-analyzer";

// Token type indices matching the legend in server.ts
const TOKEN = {
  INSTRUCTION: 0,
  REGISTER: 1,
  DEVICE: 2,
  ALIAS: 3,
  LABEL: 4,
  NUMBER: 5,
  COMMENT: 6,
  PROPERTY: 7,
  CONSTANT: 8,
  STRING: 9,
  REGISTER_ALIAS: 10,
  DEVICE_ALIAS: 11,
  BUILTIN: 12,
} as const;

// Token modifier flags
const MODIFIER = {
  DECLARATION: 1,
} as const;

// Classify a single token and add it to the builder
function addToken(
  builder: SemanticTokensBuilder,
  line: number,
  start: number,
  length: number,
  type: number,
  modifiers: number,
): void {
  builder.push(line, start, length, type, modifiers);
}

function addStringFunctionTokens(builder: SemanticTokensBuilder, line: number, start: number, value: string): void {
  const match = value.match(/^(HASH|STR)\("((?:\\.|[^"\\])*)"\)$/);
  if (!match) return;

  addToken(builder, line, start, match[1].length, TOKEN.BUILTIN, 0);
  addToken(builder, line, start + match[1].length + 1, match[2].length + 2, TOKEN.STRING, 0);
}

// Build semantic tokens from code text and analysis results
export function buildSemanticTokens(text: string, analysis: AnalyzeResult): { data: number[] } {
  const builder = new SemanticTokensBuilder();
  const lines = text.split("\n");

  const aliases = new Map(Object.entries(analysis.aliases).map(([name, target]) => [name.toLowerCase(), target]));
  const defines = new Set(Object.keys(analysis.defines).map((name) => name.toLowerCase()));

  for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
    const line = lines[lineIdx];

    // Skip empty lines
    if (/^\s*$/.test(line)) {
      continue;
    }

    // Highlight comments
    const commentMatch = line.match(/(#.*)/);
    if (commentMatch) {
      const startChar = line.indexOf("#");
      addToken(builder, lineIdx, startChar, commentMatch[1].length, TOKEN.COMMENT, 0);
      continue;
    }

    // Skip label definitions (handled by TextMate grammar)
    const labelMatch = line.match(/^\s*(\w+)\s*:/);
    if (labelMatch) {
      continue;
    }

    // Extract code part (remove comments) and split into tokens
    const codePart = line.split("#")[0].trim();
    if (!codePart) {
      continue;
    }

    const parts = codePart.split(/\s+/);
    const instruction = parts[0].toLowerCase();
    const instructionStart = line.indexOf(parts[0]);

    // Highlight instruction
    if (INSTRUCTION_SET.has(instruction)) {
      addToken(builder, lineIdx, instructionStart, parts[0].length, TOKEN.INSTRUCTION, 0);
    }

    // Process arguments - track position through the line
    let searchFrom = instructionStart + parts[0].length;
    for (let argIdx = 1; argIdx < parts.length; argIdx++) {
      const arg = parts[argIdx];
      const argStart = line.indexOf(arg, searchFrom);

      if (argStart === -1) {
        continue;
      }

      // Update search position for next argument
      searchFrom = argStart + arg.length;

      const argLower = arg.toLowerCase();

      // Classify argument type
      const aliasTarget = aliases.get(argLower);
      const isDeclaration =
        argIdx === 1 && ((instruction === "alias" && aliasTarget !== undefined) || instruction === "define");
      const modifiers = isDeclaration ? MODIFIER.DECLARATION : 0;
      if (defines.has(argLower)) {
        addToken(builder, lineIdx, argStart, arg.length, TOKEN.CONSTANT, modifiers);
      } else if (argLower === "sp" || argLower === "ra") {
        addToken(builder, lineIdx, argStart, arg.length, TOKEN.REGISTER, 0);
      } else if (aliasTarget !== undefined) {
        const target = aliasTarget.toLowerCase();
        const tokenType = isRegister(target)
          ? TOKEN.REGISTER_ALIAS
          : isDevicePin(target)
            ? TOKEN.DEVICE_ALIAS
            : TOKEN.ALIAS;
        addToken(builder, lineIdx, argStart, arg.length, tokenType, modifiers);
      } else if (isRegister(argLower)) {
        // Register (r0-r17, sp, ra)
        addToken(builder, lineIdx, argStart, arg.length, TOKEN.REGISTER, 0);
      } else if (isDevicePin(argLower)) {
        // Device (d0-d5, db, drN, drrN)
        addToken(builder, lineIdx, argStart, arg.length, TOKEN.DEVICE, 0);
      } else if (PROPERTIES_SET.has(argLower)) {
        // Device property
        addToken(builder, lineIdx, argStart, arg.length, TOKEN.PROPERTY, 0);
      } else if (isNumber(arg)) {
        // Number (decimal, hex $FF, binary %1010)
        addToken(builder, lineIdx, argStart, arg.length, TOKEN.NUMBER, 0);
      } else if (isStringFunction(arg)) {
        addStringFunctionTokens(builder, lineIdx, argStart, arg);
      }
    }
  }

  return builder.build();
}
