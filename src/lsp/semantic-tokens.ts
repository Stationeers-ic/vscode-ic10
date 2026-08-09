import { CONSTS, DEVICES, INSTRUCTIONS } from "@stationeers-ic/ic10";
// Semantic tokens provider - converts analysis results to LSP semantic tokens
// Used for syntax highlighting in VS Code
import { SemanticTokensBuilder } from "vscode-languageserver/node";
import type { AnalyzeResult } from "./ic10-analyzer";

// Pre-computed lookup sets for fast token classification
const INSTRUCTION_SET = new Set(Object.keys(INSTRUCTIONS));

const PROPERTIES_SET = new Set<string>();
for (const device of Object.values(DEVICES)) {
  if (device.logics) {
    for (const logic of device.logics) {
      PROPERTIES_SET.add(logic.name.toLowerCase());
    }
  }
}

const _CONSTANTS_SET = new Set(Object.keys(CONSTS).map((k) => k.toLowerCase()));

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

// Build semantic tokens from code text and analysis results
export function buildSemanticTokens(text: string, analysis: AnalyzeResult): { data: number[] } {
  const builder = new SemanticTokensBuilder();
  const lines = text.split("\n");

  // Build case-insensitive sets for aliases and labels
  const aliases = new Set(Object.keys(analysis.aliases).map((k) => k.toLowerCase()));
  const _labels = new Set(Object.keys(analysis.labels).map((k) => k.toLowerCase()));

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
      if (aliases.has(argLower)) {
        // Alias reference (from analysis)
        addToken(builder, lineIdx, argStart, arg.length, TOKEN.ALIAS, MODIFIER.DECLARATION);
      } else if (/^r\d+$/.test(argLower) || argLower === "sp" || argLower === "ra") {
        // Register (r0-r17, sp, ra)
        addToken(builder, lineIdx, argStart, arg.length, TOKEN.REGISTER, 0);
      } else if (
        /^d\d+$/.test(argLower) ||
        argLower === "db" ||
        /^dr\d+$/.test(argLower) ||
        /^drr\d+$/.test(argLower)
      ) {
        // Device (d0-d5, db, drN, drrN)
        addToken(builder, lineIdx, argStart, arg.length, TOKEN.DEVICE, 0);
      } else if (PROPERTIES_SET.has(argLower)) {
        // Device property
        addToken(builder, lineIdx, argStart, arg.length, TOKEN.PROPERTY, 0);
      } else if (/^\d+(\.\d+)?$/.test(arg) || /^\$[0-9a-fA-F]+$/i.test(arg) || /^%[01]+$/.test(arg)) {
        // Number (decimal, hex $FF, binary %1010)
        addToken(builder, lineIdx, argStart, arg.length, TOKEN.NUMBER, 0);
      } else if (/^HASH\(/i.test(arg) || /^STR\(/i.test(arg)) {
        // String function call
        addToken(builder, lineIdx, argStart, arg.length, TOKEN.STRING, 0);
      }
      // Constants and labels are handled by TextMate grammar
    }
  }

  return builder.build();
}
