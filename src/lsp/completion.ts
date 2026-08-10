// Context-aware completion provider for IC10 code
// Uses instruction argumentList() definitions from @stationeers-ic/ic10
import { CONSTS } from "@stationeers-ic/ic10";
import type { CompletionItem, CompletionParams } from "vscode-languageserver";
import { CompletionItemKind } from "vscode-languageserver";
import type { TextDocuments } from "vscode-languageserver/node";
import type { TextDocument } from "vscode-languageserver-textdocument";
import {
  ALL_LOGIC_TYPES,
  type ArgCalc,
  DEVICE_PINS,
  INSTRUCTION_ARG_CALCS,
  INSTRUCTIONS_MAP,
  parseLineContext,
  REGISTERS,
} from "./helpers";
import type { AnalyzeResult } from "./ic10-analyzer";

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
