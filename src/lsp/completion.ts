// Context-aware completion provider for IC10 code
// Uses instruction argumentList() definitions from @stationeers-ic/ic10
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
const INSTRUCTIONS_MAP = INSTRUCTIONS as Record<string, { name: string; description: string; example: string }>;

// Access the raw instruction classes via the instructions export
// We use a require-time trick: parse the example strings from INSTRUCTIONS
// as fallback, and try to extract from the classes at runtime
function buildArgCalcMap(): void {
  try {
    // The 'instructions' export maps name → class constructor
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

// Get completions for a specific argument calculator type
function getCompletionsForCalc(calc: ArgCalc, analysis: AnalyzeResult | undefined): CompletionItem[] {
  const items: CompletionItem[] = [];

  switch (calc) {
    case "registerLink":
      // Registers + aliases that resolve to registers
      for (const r of REGISTERS) {
        items.push({ label: r, kind: CompletionItemKind.Variable, detail: "Register" });
      }
      if (analysis) {
        for (const [name, value] of Object.entries(analysis.aliases)) {
          if (/^r\d+$/.test(value) || value === "sp" || value === "ra") {
            items.push({ label: name, kind: CompletionItemKind.Variable, detail: `Alias → ${value}` });
          }
        }
      }
      break;

    case "devicePin":
      for (const d of DEVICE_PINS) {
        items.push({ label: d, kind: CompletionItemKind.Variable, detail: "Device" });
      }
      if (analysis) {
        for (const [name, value] of Object.entries(analysis.aliases)) {
          if (/^d\d+$/.test(value) || value === "db") {
            items.push({ label: name, kind: CompletionItemKind.Variable, detail: `Alias → ${value}` });
          }
        }
      }
      break;

    case "deviceId":
      for (const d of DEVICE_PINS) {
        items.push({ label: d, kind: CompletionItemKind.Variable, detail: "Device" });
      }
      break;

    case "devicePinOrId":
      for (const d of DEVICE_PINS) {
        items.push({ label: d, kind: CompletionItemKind.Variable, detail: "Device" });
      }
      if (analysis) {
        for (const [name, value] of Object.entries(analysis.aliases)) {
          if (/^d\d+$/.test(value) || value === "db") {
            items.push({ label: name, kind: CompletionItemKind.Variable, detail: `Alias → ${value}` });
          }
        }
      }
      break;

    case "deviceHash":
      // HASH() constants and numbers
      for (const name of Object.keys(CONSTS)) {
        items.push({ label: name, kind: CompletionItemKind.Constant, detail: "Constant" });
      }
      break;

    case "logic":
    case "logicSlot":
      // LogicType property names
      for (const name of ALL_LOGIC_TYPES) {
        items.push({ label: name, kind: CompletionItemKind.Property, detail: "LogicType" });
      }
      break;

    case "logicBatchMethod":
    case "logicReagentMode":
      // Numeric values
      items.push({ label: "0", kind: CompletionItemKind.Value, detail: "Mode" });
      items.push({ label: "1", kind: CompletionItemKind.Value, detail: "Mode" });
      items.push({ label: "2", kind: CompletionItemKind.Value, detail: "Mode" });
      break;

    case "reagentHash":
      for (const name of Object.keys(CONSTS)) {
        items.push({ label: name, kind: CompletionItemKind.Constant, detail: "Constant" });
      }
      break;

    case "anyNumber":
      // Registers, constants, defines, aliases to registers
      for (const r of REGISTERS) {
        items.push({ label: r, kind: CompletionItemKind.Variable, detail: "Register" });
      }
      for (const name of Object.keys(CONSTS)) {
        items.push({ label: name, kind: CompletionItemKind.Constant, detail: "Constant" });
      }
      if (analysis) {
        for (const [name, value] of Object.entries(analysis.aliases)) {
          items.push({ label: name, kind: CompletionItemKind.Variable, detail: `Alias → ${value}` });
        }
        for (const [name, value] of Object.entries(analysis.defines)) {
          items.push({ label: name, kind: CompletionItemKind.Constant, detail: `Define → ${value}` });
        }
      }
      break;

    case "jumpTarget":
      // Labels
      if (analysis) {
        for (const name of Object.keys(analysis.labels)) {
          items.push({ label: name, kind: CompletionItemKind.Function, detail: "Label" });
        }
      }
      break;

    case "custom":
      // For custom args (alias, define), show everything
      break;
  }

  return items;
}

// Instruction items cache
let instructionItems: CompletionItem[] | null = null;

function getInstructionItems(): CompletionItem[] {
  if (instructionItems) return instructionItems;
  instructionItems = Object.entries(INSTRUCTIONS_MAP).map(([name, instr]) => ({
    label: name,
    kind: CompletionItemKind.Keyword,
    detail: "Instruction",
    documentation: instr.description,
  }));
  return instructionItems;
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

  // Skip label definitions (name: ...)
  if (/^\w+\s*:/.test(trimmed)) {
    const afterLabel = trimmed.replace(/^\w+\s*:\s*/, "");
    if (afterLabel.length === 0) {
      return { instruction: null, argIndex: 0, partialWord: "" };
    }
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
  const argIndex = beforeCursor.endsWith(" ") || trimmed.endsWith(" ") ? parts.length - 1 : parts.length - 2;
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
      if (ctx.argIndex === 1) return [];
      if (ctx.argIndex === 2) {
        const items: CompletionItem[] = [];
        for (const r of REGISTERS) {
          items.push({ label: r, kind: CompletionItemKind.Variable, detail: "Register" });
        }
        for (const d of DEVICE_PINS) {
          items.push({ label: d, kind: CompletionItemKind.Variable, detail: "Device" });
        }
        return items;
      }
      return [];
    }

    if (ctx.instruction === "define") {
      if (ctx.argIndex === 2) {
        // Value: constants
        return Object.keys(CONSTS).map((name) => ({
          label: name,
          kind: CompletionItemKind.Constant,
          detail: "Constant",
        }));
      }
      return [];
    }

    // Look up instruction argument calculator types
    const instrName = ctx.instruction ?? "";
    const argCalcs = INSTRUCTION_ARG_CALCS.get(instrName);

    if (!argCalcs || argCalcs.length === 0) {
      // Unknown instruction or no args (like yield) — show everything
      return getFallbackItems(analysis);
    }

    // argIndex is 1-based (1 = first arg), argCalcs is 0-indexed
    const argPosition = ctx.argIndex - 1;
    if (argPosition >= argCalcs.length) {
      return getFallbackItems(analysis);
    }

    const calc = argCalcs[argPosition];
    return getCompletionsForCalc(calc, analysis);
  };
}

// Fallback: show all items
function getFallbackItems(analysis: AnalyzeResult | undefined): CompletionItem[] {
  const items: CompletionItem[] = [];
  for (const r of REGISTERS) {
    items.push({ label: r, kind: CompletionItemKind.Variable, detail: "Register" });
  }
  for (const d of DEVICE_PINS) {
    items.push({ label: d, kind: CompletionItemKind.Variable, detail: "Device" });
  }
  for (const name of Object.keys(CONSTS)) {
    items.push({ label: name, kind: CompletionItemKind.Constant, detail: "Constant" });
  }
  for (const name of ALL_LOGIC_TYPES) {
    items.push({ label: name, kind: CompletionItemKind.Property, detail: "LogicType" });
  }
  if (analysis) {
    for (const [name, value] of Object.entries(analysis.aliases)) {
      items.push({ label: name, kind: CompletionItemKind.Variable, detail: `Alias → ${value}` });
    }
  }
  return items;
}

// Legacy export for backward compatibility
export function getCompletions(): CompletionItem[] {
  return getInstructionItems();
}
