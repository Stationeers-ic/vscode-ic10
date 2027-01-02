// Semantic tokens provider - converts analysis results to LSP semantic tokens
// Used for syntax highlighting in VS Code
import { LogicSlot } from "@stationeers-ic/ic10";
import { SemanticTokensBuilder } from "vscode-languageserver/node";

import { INSTRUCTION_SET, isDevicePin, isNumber, isRegister, isStringFunction, PROPERTIES_SET } from "./helpers";
import type { AnalyzeResult } from "./ic10-analyzer";
import { getInstructionArgCalcs } from "./instruction-rules";
import { parseCodeLine } from "./line-tokens";

// Token type indices matching the legend in server.ts
export const TOKEN = {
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

const MODIFIER = {
  DECLARATION: 1,
} as const;

const LOGIC_SLOT_NAMES: Set<string> = (() => {
  try {
    return new Set(Array.from(LogicSlot.keys() as Iterable<string>).map((name) => name.toLowerCase()));
  } catch {
    return new Set();
  }
})();

function addToken(
  builder: SemanticTokensBuilder,
  line: number,
  start: number,
  length: number,
  type: number,
  modifiers: number,
): void {
  if (length <= 0) return;
  builder.push(line, start, length, type, modifiers);
}

function addStringFunctionTokens(builder: SemanticTokensBuilder, line: number, start: number, value: string): void {
  const match = value.match(/^(HASH|STR)\("((?:\\.|[^"\\])*)"\)$/i);
  if (!match) return;

  addToken(builder, line, start, match[1].length, TOKEN.BUILTIN, 0);
  addToken(builder, line, start + match[1].length + 1, match[2].length + 2, TOKEN.STRING, 0);
}

function aliasTokenType(target: string): number {
  if (isRegister(target)) return TOKEN.REGISTER_ALIAS;
  if (isDevicePin(target)) return TOKEN.DEVICE_ALIAS;
  return TOKEN.ALIAS;
}

export function buildSemanticTokens(text: string, analysis: AnalyzeResult): { data: number[] } {
  const builder = new SemanticTokensBuilder();
  const lines = text.split("\n");

  const aliases = new Map(Object.entries(analysis.aliases));
  const defines = new Set(Object.keys(analysis.defines));
  const labels = new Set(Object.keys(analysis.labels));

  for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
    const line = lines[lineIdx];
    const cleanLine = line.endsWith("\r") ? line.slice(0, -1) : line;
    if (/^\s*$/.test(cleanLine) && cleanLine.trim() === "") continue;

    const parsed = parseCodeLine(cleanLine);

    if (parsed.label) {
      addToken(
        builder,
        lineIdx,
        parsed.label.start,
        parsed.label.end - parsed.label.start,
        TOKEN.LABEL,
        MODIFIER.DECLARATION,
      );
    }

    const instruction = parsed.instruction;
    if (instruction && INSTRUCTION_SET.has(instruction.name)) {
      addToken(builder, lineIdx, instruction.start, instruction.end - instruction.start, TOKEN.INSTRUCTION, 0);
    }

    const calcs = instruction ? getInstructionArgCalcs(instruction.name) : [];

    for (let i = 0; i < parsed.operands.length; i++) {
      const op = parsed.operands[i];
      const arg = op.text;
      const argLower = arg.toLowerCase();

      if ((instruction?.name === "alias" || instruction?.name === "define") && i === 0 && !op.afterDot) {
        if (instruction.name === "alias") {
          const target = aliases.get(arg) ?? parsed.operands[1]?.text ?? "";
          addToken(builder, lineIdx, op.start, op.end - op.start, aliasTokenType(target), MODIFIER.DECLARATION);
        } else {
          addToken(builder, lineIdx, op.start, op.end - op.start, TOKEN.CONSTANT, MODIFIER.DECLARATION);
        }
        continue;
      }

      if (op.afterDot || (arg.includes('"') && !isStringFunction(arg))) continue;

      const argCalc = calcs[i];
      const aliasTarget = aliases.get(arg);
      const length = op.end - op.start;

      if (
        argCalc === "jumpTarget" &&
        (labels.has(arg) || (/^[A-Za-z_][A-Za-z0-9_]*$/.test(arg) && aliasTarget === undefined && !defines.has(arg)))
      ) {
        addToken(builder, lineIdx, op.start, length, TOKEN.LABEL, 0);
      } else if (arg === "sp" || arg === "ra") {
        addToken(builder, lineIdx, op.start, length, TOKEN.REGISTER, 0);
      } else if (aliasTarget !== undefined) {
        addToken(builder, lineIdx, op.start, length, aliasTokenType(aliasTarget), 0);
      } else if (defines.has(arg)) {
        addToken(builder, lineIdx, op.start, length, TOKEN.CONSTANT, 0);
      } else if (isRegister(arg)) {
        addToken(builder, lineIdx, op.start, length, TOKEN.REGISTER, 0);
      } else if (isDevicePin(arg)) {
        addToken(builder, lineIdx, op.start, length, TOKEN.DEVICE, 0);
      } else if (
        (argCalc === "logic" && PROPERTIES_SET.has(argLower)) ||
        (argCalc === "logicSlot" && (LOGIC_SLOT_NAMES.has(argLower) || PROPERTIES_SET.has(argLower)))
      ) {
        addToken(builder, lineIdx, op.start, length, TOKEN.PROPERTY, 0);
      } else if (isNumber(arg)) {
        addToken(builder, lineIdx, op.start, length, TOKEN.NUMBER, 0);
      } else if (isStringFunction(arg)) {
        addStringFunctionTokens(builder, lineIdx, op.start, arg);
      }
    }

    // Emit comment suffix last so tokens remain ordered by position on the line.
    if (parsed.commentStart >= 0 && parsed.commentStart < cleanLine.length) {
      addToken(builder, lineIdx, parsed.commentStart, cleanLine.length - parsed.commentStart, TOKEN.COMMENT, 0);
    }
  }

  return builder.build();
}
