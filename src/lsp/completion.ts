// Context-aware completion provider for IC10 code
// Parses instruction example strings to determine argument types per position
import { CONSTS, DEVICES, INSTRUCTIONS } from "@stationeers-ic/ic10";
import type { CompletionItem, CompletionParams } from "vscode-languageserver";
import { CompletionItemKind } from "vscode-languageserver";
import type { TextDocuments } from "vscode-languageserver/node";
import type { TextDocument } from "vscode-languageserver-textdocument";
import type { AnalyzeResult } from "./ic10-analyzer";

// Pre-defined registers (r0-r17, sp, ra)
const REGISTERS = Array.from({ length: 18 }, (_, i) => `r${i}`).concat(["sp", "ra"]);

// Pre-defined devices (d0-d5, db)
const DEVICE_PINS = ["d0", "d1", "d2", "d3", "d4", "d5", "db"];

// All LogicType property names from DEVICES
const ALL_LOGIC_TYPES: string[] = (() => {
  const props = new Set<string>();
  for (const device of Object.values(DEVICES)) {
    if (device.logics) {
      for (const logic of device.logics) {
        props.add(logic.name);
      }
    }
  }
  return Array.from(props).sort();
})();

// Parsed argument type from instruction example
type ArgType = "register" | "device" | "deviceId" | "number" | "logicType" | "label" | "string" | "any";

// Parse instruction example to extract argument types
// Example: "s device(d?|r?|id) logicType r?" → ["device", "logicType", "register"]
// Example: "add r? a(r?|num) b(r?|num)" → ["register", "register|number", "register|number"]
function parseArgTypes(example: string): ArgType[][] {
  const parts = example.split(/\s+/);
  if (parts.length < 2) return [];

  const result: ArgType[][] = [];

  // Skip instruction name (first part)
  for (let i = 1; i < parts.length; i++) {
    const part = parts[i];
    const types: ArgType[] = [];

    // Match patterns like "device(d?|r?|id)" or "a(r?|num)"
    const namedMatch = part.match(/^([a-zA-Z_]\w*)?\((.+)\)$/);
    if (namedMatch) {
      const typeSpecs = namedMatch[2].split("|");
      for (const spec of typeSpecs) {
        const mapped = mapSpecToArgType(spec.trim());
        if (mapped) types.push(mapped);
      }
    } else {
      // Plain type like "r?", "num", "logicType", "int", "str", "deviceHash"
      const mapped = mapSpecToArgType(part);
      if (mapped) types.push(mapped);
    }

    result.push(types.length > 0 ? types : ["any"]);
  }

  return result;
}

// Map a single type spec to ArgType
function mapSpecToArgType(spec: string): ArgType | null {
  switch (spec) {
    case "r?":
      return "register";
    case "d?":
      return "device";
    case "id":
      return "deviceId";
    case "num":
      return "number";
    case "logicType":
      return "logicType";
    case "int":
      return "label";
    case "str":
      return "string";
    case "deviceHash":
      return "number";
    case "batchMode":
      return "number";
    default:
      return null;
  }
}

// Pre-parse all instruction argument types
const INSTRUCTION_ARG_TYPES = new Map<string, ArgType[][]>();
for (const [name, instr] of Object.entries(INSTRUCTIONS)) {
  const parsed = parseArgTypes(instr.example);
  if (parsed.length > 0) {
    INSTRUCTION_ARG_TYPES.set(name, parsed);
  }
}

// Completion items cache
let registerItems: CompletionItem[] | null = null;
let devicePinItems: CompletionItem[] | null = null;
let logicTypeItems: CompletionItem[] | null = null;
let constantItems: CompletionItem[] | null = null;
let instructionItems: CompletionItem[] | null = null;

function getRegisterItems(): CompletionItem[] {
  if (registerItems) return registerItems;
  registerItems = REGISTERS.map((r) => ({
    label: r,
    kind: CompletionItemKind.Variable,
    detail: "Register",
  }));
  return registerItems;
}

function getDevicePinItems(): CompletionItem[] {
  if (devicePinItems) return devicePinItems;
  devicePinItems = DEVICE_PINS.map((d) => ({
    label: d,
    kind: CompletionItemKind.Variable,
    detail: "Device",
  }));
  return devicePinItems;
}

function getLogicTypeItems(): CompletionItem[] {
  if (logicTypeItems) return logicTypeItems;
  logicTypeItems = ALL_LOGIC_TYPES.map((name) => ({
    label: name,
    kind: CompletionItemKind.Property,
    detail: "LogicType",
  }));
  return logicTypeItems;
}

function getConstantItems(): CompletionItem[] {
  if (constantItems) return constantItems;
  constantItems = Object.keys(CONSTS).map((name) => ({
    label: name,
    kind: CompletionItemKind.Constant,
    detail: "Constant",
  }));
  return constantItems;
}

function getInstructionItems(): CompletionItem[] {
  if (instructionItems) return instructionItems;
  instructionItems = Object.entries(INSTRUCTIONS).map(([name, instr]) => ({
    label: name,
    kind: CompletionItemKind.Keyword,
    detail: "Instruction",
    documentation: instr.description,
  }));
  return instructionItems;
}

// Get completions for a specific argument type
function getCompletionsForType(argType: ArgType, analysis: AnalyzeResult | undefined): CompletionItem[] {
  const items: CompletionItem[] = [];

  switch (argType) {
    case "register":
      items.push(...getRegisterItems());
      // Add aliases that resolve to registers
      if (analysis) {
        for (const [name, value] of Object.entries(analysis.aliases)) {
          if (/^r\d+$/.test(value) || value === "sp" || value === "ra") {
            items.push({
              label: name,
              kind: CompletionItemKind.Variable,
              detail: `Alias → ${value}`,
            });
          }
        }
      }
      break;

    case "device":
      items.push(...getDevicePinItems());
      // Add aliases that resolve to devices
      if (analysis) {
        for (const [name, value] of Object.entries(analysis.aliases)) {
          if (/^d\d+$/.test(value) || value === "db") {
            items.push({
              label: name,
              kind: CompletionItemKind.Variable,
              detail: `Alias → ${value}`,
            });
          }
        }
      }
      break;

    case "deviceId":
      items.push(...getDevicePinItems());
      break;

    case "logicType":
      items.push(...getLogicTypeItems());
      break;

    case "number":
      // Numbers: constants + aliases to numbers
      items.push(...getConstantItems());
      if (analysis) {
        for (const [name, value] of Object.entries(analysis.defines)) {
          items.push({
            label: name,
            kind: CompletionItemKind.Constant,
            detail: `Define → ${value}`,
          });
        }
      }
      break;

    case "label":
      if (analysis) {
        for (const name of Object.keys(analysis.labels)) {
          items.push({
            label: name,
            kind: CompletionItemKind.Function,
            detail: "Label",
          });
        }
      }
      break;

    case "string":
      // Free text, no specific suggestions
      break;

    case "any":
      // All types
      items.push(...getRegisterItems());
      items.push(...getDevicePinItems());
      items.push(...getConstantItems());
      if (analysis) {
        for (const [name, value] of Object.entries(analysis.aliases)) {
          items.push({
            label: name,
            kind: CompletionItemKind.Variable,
            detail: `Alias → ${value}`,
          });
        }
      }
      break;
  }

  return items;
}

// Parse line context to determine instruction and argument position
function parseLineContext(
  lineText: string,
  character: number,
): {
  instruction: string | null;
  argIndex: number;
  partialWord: string;
} {
  const beforeCursor = lineText.substring(0, character);
  const trimmed = beforeCursor.trimStart();
  const _indent = beforeCursor.length - trimmed.length;

  // Skip label definitions (name: ...)
  if (/^\w+\s*:/.test(trimmed)) {
    const afterLabel = trimmed.replace(/^\w+\s*:\s*/, "");
    if (afterLabel.length === 0) {
      // After label colon, could be instruction
      return { instruction: null, argIndex: 0, partialWord: "" };
    }
    // Recurse into the part after label
    return parseLineContext(afterLabel, afterLabel.length);
  }

  const parts = trimmed.split(/\s+/);

  if (parts.length === 0 || (parts.length === 1 && !beforeCursor.endsWith(" ") && !trimmed.endsWith(" "))) {
    return {
      instruction: null,
      argIndex: 0,
      partialWord: parts[0] || "",
    };
  }

  const instruction = parts[0].toLowerCase();
  const argIndex =
    beforeCursor.endsWith(" ") || trimmed.endsWith(" ")
      ? parts.length - 1 // after space = next arg position
      : parts.length - 2; // typing current arg

  // Ensure argIndex is at least 1 (0 = instruction position)
  const normalizedArgIndex = Math.max(1, argIndex);

  const partialWord = beforeCursor.endsWith(" ") || trimmed.endsWith(" ") ? "" : parts[parts.length - 1] || "";

  return { instruction, argIndex: normalizedArgIndex, partialWord };
}

// Create context-aware completion handler
export function createCompletionHandler(
  documents: TextDocuments<TextDocument>,
  getAnalysis: (uri: string) => AnalyzeResult | undefined,
) {
  return (params: CompletionParams): CompletionItem[] => {
    const document = documents.get(params.textDocument.uri);
    if (!document) return getInstructionItems();

    const text = document.getText();
    const lines = text.split("\n");
    const line = params.position.line;
    const lineText = lines[line] || "";
    const ctx = parseLineContext(lineText, params.position.character);
    const analysis = getAnalysis(params.textDocument.uri);

    // Position 0: instructions only
    if (ctx.argIndex === 0) {
      return getInstructionItems();
    }

    // Special handling for alias/define
    if (ctx.instruction === "alias") {
      if (ctx.argIndex === 1) return []; // alias name = free text
      if (ctx.argIndex === 2) {
        // alias target: registers + devices
        return [...getRegisterItems(), ...getDevicePinItems()];
      }
      return [];
    }

    if (ctx.instruction === "define") {
      return []; // define name and value are free text
    }

    // Look up instruction argument types
    const instrName = ctx.instruction ?? "";
    const argTypes = INSTRUCTION_ARG_TYPES.get(instrName);
    if (!argTypes) {
      // Unknown instruction, show everything
      return getFallbackItems(analysis);
    }

    // argIndex is 1-based (1 = first arg), argTypes is 0-indexed
    const argPosition = ctx.argIndex - 1;
    if (argPosition >= argTypes.length) {
      // Extra arguments beyond what's defined
      return getFallbackItems(analysis);
    }

    const types = argTypes[argPosition];
    const items: CompletionItem[] = [];

    for (const argType of types) {
      items.push(...getCompletionsForType(argType, analysis));
    }

    return items;
  };
}

// Fallback: show all items
function getFallbackItems(analysis: AnalyzeResult | undefined): CompletionItem[] {
  const items: CompletionItem[] = [];
  items.push(...getRegisterItems());
  items.push(...getDevicePinItems());
  items.push(...getConstantItems());
  items.push(...getLogicTypeItems());
  if (analysis) {
    for (const [name, value] of Object.entries(analysis.aliases)) {
      items.push({
        label: name,
        kind: CompletionItemKind.Variable,
        detail: `Alias → ${value}`,
      });
    }
  }
  return items;
}

// Legacy export for backward compatibility
export function getCompletions(): CompletionItem[] {
  return getInstructionItems();
}
