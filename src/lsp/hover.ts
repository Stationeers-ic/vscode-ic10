// Enhanced hover provider - shows documentation for instructions, aliases, constants, properties, registers
import { CONSTS, DEVICES, INSTRUCTIONS } from "@stationeers-ic/ic10";
import type { Hover, TextDocumentPositionParams } from "vscode-languageserver";
import type { TextDocuments } from "vscode-languageserver/node";
import type { TextDocument } from "vscode-languageserver-textdocument";
import type { AnalyzeResult } from "./ic10-analyzer";

const INSTRUCTIONS_MAP = INSTRUCTIONS as Record<string, { name: string; description: string; example: string }>;

// Argument calculator types from @stationeers-ic/ic10
type ArgCalc =
  | "registerLink"
  | "devicePin"
  | "deviceId"
  | "devicePinOrId"
  | "deviceHash"
  | "logic"
  | "logicSlot"
  | "logicBatchMethod"
  | "logicReagentMode"
  | "reagentHash"
  | "anyNumber"
  | "jumpTarget"
  | "custom";

// Extract argument calculator types from instruction class source
function extractArgTypes(cls: { prototype: { argumentList: { toString(): string } } }): ArgCalc[] {
  const src = cls.prototype.argumentList.toString();
  const args: ArgCalc[] = [];

  const kMatches = [...src.matchAll(/K\.(\w+)\(/g)];
  if (kMatches.length > 0) {
    for (const m of kMatches) {
      args.push(m[1] as ArgCalc);
    }
  } else if (src.includes("canBeAlias") || src.includes("canBeLabel")) {
    args.push("custom");
  }

  return args;
}

// Pre-compute argument types for all instructions
const INSTRUCTION_ARG_CALCS = new Map<string, ArgCalc[]>();

function buildArgCalcMap(): void {
  try {
    const mod = require("@stationeers-ic/ic10");
    const instrClasses = mod.instructions;
    if (instrClasses && typeof instrClasses === "object") {
      for (const [name, cls] of Object.entries(instrClasses)) {
        if (cls && typeof cls === "function" && cls.prototype?.argumentList) {
          INSTRUCTION_ARG_CALCS.set(
            name,
            extractArgTypes(cls as { prototype: { argumentList: { toString(): string } } }),
          );
        }
      }
    }
  } catch {
    // Fallback: will use example-based parsing
  }
}

buildArgCalcMap();

// Parse line context to determine instruction and argument position
function parseLineContext(
  lineText: string,
  character: number,
): {
  instruction: string | null;
  argIndex: number;
} {
  const beforeCursor = lineText.substring(0, character);
  const trimmed = beforeCursor.trimStart();

  // Skip label definitions (name: ...)
  if (/^\w+\s*:/.test(trimmed)) {
    const afterLabel = trimmed.replace(/^\w+\s*:\s*/, "");
    if (afterLabel.length === 0) {
      return { instruction: null, argIndex: 0 };
    }
    return parseLineContext(afterLabel, afterLabel.length);
  }

  const parts = trimmed.split(/\s+/);

  if (parts.length === 0 || (parts.length === 1 && !beforeCursor.endsWith(" ") && !trimmed.endsWith(" "))) {
    return { instruction: null, argIndex: 0 };
  }

  const instruction = parts[0].toLowerCase();
  const argIndex = beforeCursor.endsWith(" ") || trimmed.endsWith(" ") ? parts.length - 1 : parts.length - 2;
  const normalizedArgIndex = Math.max(1, argIndex);

  return { instruction, argIndex: normalizedArgIndex };
}

// Check if the current position is in a property argument context
function isPropertyContext(lineText: string, character: number): boolean {
  const ctx = parseLineContext(lineText, character);
  if (!ctx.instruction || ctx.argIndex === 0) return false;

  const argCalcs = INSTRUCTION_ARG_CALCS.get(ctx.instruction);
  if (!argCalcs || argCalcs.length === 0) return false;

  const argPosition = ctx.argIndex - 1;
  if (argPosition >= argCalcs.length) return false;

  const calc = argCalcs[argPosition];
  return calc === "logic" || calc === "logicSlot";
}

function parseExampleArgs(example: string): { name: string; types: string[] }[] {
  const parts = example.split(/\s+/);
  if (parts.length < 2) return [];

  const args: { name: string; types: string[] }[] = [];
  for (let i = 1; i < parts.length; i++) {
    const part = parts[i];
    const match = part.match(/^([a-zA-Z_]\w*)?\((.+)\)$/);

    if (match) {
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
      args.push({ name: `arg${i}`, types: ["register"] });
    } else if (part === "device" || part.startsWith("device")) {
      args.push({ name: "device", types: ["device"] });
    } else if (part === "logicType") {
      args.push({ name: "logic", types: ["logic type"] });
    } else {
      args.push({ name: part, types: ["value"] });
    }
  }
  return args;
}

function buildInstructionHover(name: string): Hover | null {
  const instr = INSTRUCTIONS_MAP[name.toLowerCase()];
  if (!instr) return null;

  const args = parseExampleArgs(instr.example);
  const lines: string[] = [];

  lines.push(`**${instr.name}**`);
  lines.push("");
  lines.push(instr.description);
  lines.push("");
  lines.push("```ic10");
  lines.push(instr.example);
  lines.push("```");

  if (args.length > 0) {
    lines.push("");
    lines.push("**Arguments:**");
    for (const arg of args) {
      lines.push(`- \`${arg.name}\` — ${arg.types.join(" | ")}`);
    }
  }

  return { contents: { kind: "markdown", value: lines.join("\n") } };
}

function buildAliasHover(name: string, analysis: AnalyzeResult): Hover | null {
  const aliasName = Object.keys(analysis.aliases).find((k) => k.toLowerCase() === name.toLowerCase());
  if (!aliasName) return null;

  const value = analysis.aliases[aliasName];
  const lines: string[] = [];
  lines.push(`**alias** \`${aliasName}\``);
  lines.push("");
  lines.push(`→ \`${value}\``);

  if (/^d\d+$/.test(value) || value === "db") {
    lines.push("");
    lines.push("*Device pin*");
  } else if (/^r\d+$/.test(value) || value === "sp" || value === "ra") {
    lines.push("");
    lines.push("*Register*");
  }

  return { contents: { kind: "markdown", value: lines.join("\n") } };
}

function buildDefineHover(name: string, analysis: AnalyzeResult): Hover | null {
  const defineName = Object.keys(analysis.defines).find((k) => k.toLowerCase() === name.toLowerCase());
  if (!defineName) return null;

  const value = analysis.defines[defineName];
  return {
    contents: {
      kind: "markdown",
      value: `**define** \`${defineName}\`\n\n→ \`${value}\``,
    },
  };
}

function buildLabelHover(name: string, analysis: AnalyzeResult): Hover | null {
  const labelName = Object.keys(analysis.labels).find((k) => k.toLowerCase() === name.toLowerCase());
  if (!labelName) return null;

  const lineNum = analysis.labels[labelName];
  return {
    contents: {
      kind: "markdown",
      value: `**label** \`${labelName}\`\n\n→ line ${lineNum + 1}`,
    },
  };
}

function buildConstantHover(name: string, allowSuffixMatch = false): Hover | null {
  const nameLower = name.toLowerCase();

  // Exact match first
  const matches: { name: string; value: number }[] = [];
  const exactKey = Object.keys(CONSTS).find((k) => k.toLowerCase() === nameLower);
  if (exactKey) {
    matches.push({ name: exactKey, value: (CONSTS as Record<string, number>)[exactKey] });
  } else if (allowSuffixMatch) {
    // Suffix match: find constants ending with .Name (e.g. "Setting" → "LogicType.Setting")
    // Only when in property argument context (e.g. s db Setting 1)
    const suffix = `.${nameLower}`;
    for (const [key, value] of Object.entries(CONSTS)) {
      if (key.toLowerCase().endsWith(suffix)) {
        matches.push({ name: key, value: value as number });
      }
    }
  }

  if (matches.length === 0) return null;

  const lines: string[] = [];
  for (const m of matches) {
    lines.push(`**constant** \`${m.name}\``);
    lines.push("");
    lines.push(`Value: \`${m.value}\``);
    lines.push("");
    lines.push(`Hex: \`0x${m.value.toString(16).toUpperCase()}\``);
    if (matches.length > 1) lines.push("");
  }

  return { contents: { kind: "markdown", value: lines.join("\n") } };
}

function buildPropertyHover(name: string): Hover | null {
  const propNameLower = name.toLowerCase();
  let foundLogic: any = null;

  for (const device of Object.values(DEVICES)) {
    if (device.logics) {
      for (const logic of device.logics) {
        if (logic.name.toLowerCase() === propNameLower) {
          foundLogic = logic;
          break;
        }
      }
    }
    if (foundLogic) break;
  }

  if (!foundLogic) return null;

  const lines: string[] = [];
  lines.push(`**property** \`${foundLogic.name}\``);
  lines.push("");

  if (foundLogic.access) lines.push(`Access: \`${foundLogic.access}\``);
  if (foundLogic.type) lines.push(`Type: \`${foundLogic.type}\``);
  if (foundLogic.min !== undefined && foundLogic.max !== undefined) {
    lines.push(`Range: \`${foundLogic.min}\` — \`${foundLogic.max}\``);
  }

  return { contents: { kind: "markdown", value: lines.join("\n") } };
}

function buildRegisterHover(name: string, analysis: AnalyzeResult | null): Hover | null {
  const regLower = name.toLowerCase();
  if (!/^r\d+$/.test(regLower) && regLower !== "sp" && regLower !== "ra") return null;

  const lines: string[] = [];

  if (analysis) {
    const aliasName = Object.keys(analysis.aliases).find((k) => {
      return analysis.aliases[k].toLowerCase() === regLower;
    });
    if (aliasName) {
      lines.push(`**register** \`${name}\``);
      lines.push("");
      lines.push(`Alias: \`${aliasName}\``);
    } else {
      lines.push(`**register** \`${name}\``);
    }
  } else {
    lines.push(`**register** \`${name}\``);
  }

  return { contents: { kind: "markdown", value: lines.join("\n") } };
}

function extractHoverValue(hover: Hover): string {
  const c = hover.contents;
  if (typeof c === "string") return c;
  if (Array.isArray(c)) return c.map((s) => (typeof s === "string" ? s : s.value)).join("\n");
  return c.value;
}

// Create hover handler with analysis cache access
export function createHoverHandler(
  documents: TextDocuments<TextDocument>,
  getAnalysis?: (uri: string) => AnalyzeResult | undefined,
) {
  return (params: TextDocumentPositionParams): Hover | null => {
    const document = documents.get(params.textDocument.uri);
    if (!document) return null;

    const text = document.getText();
    const lines = text.split("\n");
    const line = lines[params.position.line];
    if (!line) return null;

    const wordRange = getWordAtPosition(line, params.position.character);
    if (!wordRange) return null;

    const word = line.substring(wordRange.start, wordRange.end);
    const wordLower = word.toLowerCase();
    const analysis = getAnalysis ? getAnalysis(params.textDocument.uri) : null;

    // Check if we're in a property argument context (e.g. s db Setting 1)
    const inPropertyContext = isPropertyContext(line, wordRange.start);

    // Try each hover type
    const instrHover = buildInstructionHover(wordLower);
    if (instrHover) return instrHover;

    const constHover = buildConstantHover(word, inPropertyContext);
    const propHover = buildPropertyHover(word);

    // Combine property + constant hover when both match
    if (constHover && propHover) {
      const propValue = extractHoverValue(propHover);
      const constValue = extractHoverValue(constHover);
      return {
        contents: {
          kind: "markdown",
          value: `${propValue}\n\n---\n\n${constValue}`,
        },
      };
    }
    if (constHover) return constHover;
    if (propHover) return propHover;

    if (analysis) {
      const aliasHover = buildAliasHover(word, analysis);
      if (aliasHover) return aliasHover;

      const defineHover = buildDefineHover(word, analysis);
      if (defineHover) return defineHover;

      const labelHover = buildLabelHover(word, analysis);
      if (labelHover) return labelHover;
    }

    const regHover = buildRegisterHover(word, analysis ?? null);
    if (regHover) return regHover;

    return null;
  };
}

function getWordAtPosition(line: string, character: number): { start: number; end: number } | null {
  if (character < 0 || character >= line.length) return null;

  let start = character;
  let end = character;

  while (start > 0 && /[a-zA-Z0-9_.]/.test(line[start - 1])) start--;
  while (end < line.length && /[a-zA-Z0-9_.]/.test(line[end])) end++;

  if (start === end) return null;
  return { start, end };
}
