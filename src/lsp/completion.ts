// Context-aware completion provider for IC10 code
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

// Instructions that use device properties as arguments
const DEVICE_PROPERTY_INSTRUCTIONS = new Set(["l", "s", "lb", "sb", "ls", "ss", "lr"]);

// Instructions that use jump targets
const JUMP_INSTRUCTIONS = new Set(["j", "jal", "jr", "beq", "bne", "bgt", "blt", "bge", "ble", "bdse", "bdns", "bal"]);

// Instructions that define aliases
const _DEFINE_INSTRUCTIONS = new Set(["alias", "define"]);

// Cache for base completion items
let baseItems: CompletionItem[] | null = null;

// Build base completion items (instructions, registers, devices, constants)
function getBaseItems(): CompletionItem[] {
  if (baseItems) return baseItems;

  const items: CompletionItem[] = [];

  for (const [name, instr] of Object.entries(INSTRUCTIONS)) {
    items.push({
      label: name,
      kind: CompletionItemKind.Keyword,
      detail: "Instruction",
      documentation: instr.description,
    });
  }

  for (const reg of REGISTERS) {
    items.push({
      label: reg,
      kind: CompletionItemKind.Variable,
      detail: "Register",
    });
  }

  for (const dev of DEVICE_PINS) {
    items.push({
      label: dev,
      kind: CompletionItemKind.Variable,
      detail: "Device",
    });
  }

  for (const name of Object.keys(CONSTS)) {
    items.push({
      label: name,
      kind: CompletionItemKind.Constant,
      detail: "Constant",
    });
  }

  baseItems = items;
  return items;
}

// Get all property names from DEVICES
function getAllPropertyNames(): string[] {
  const props = new Set<string>();
  for (const device of Object.values(DEVICES)) {
    if (device.logics) {
      for (const logic of device.logics) {
        props.add(logic.name);
      }
    }
  }
  return Array.from(props);
}

// Determine what kind of completions to offer based on line context
interface CompletionContext {
  instruction: string | null;
  argIndex: number;
  partialWord: string;
}

function parseCompletionContext(lineText: string, character: number): CompletionContext {
  const beforeCursor = lineText.substring(0, character);
  const parts = beforeCursor.split(/\s+/);

  if (parts.length === 0 || (parts.length === 1 && !beforeCursor.endsWith(" "))) {
    return {
      instruction: null,
      argIndex: 0,
      partialWord: parts[0] || "",
    };
  }

  const instruction = parts[0].toLowerCase();
  const argIndex = beforeCursor.endsWith(" ") ? parts.length : parts.length - 1;
  const partialWord = beforeCursor.endsWith(" ") ? "" : parts[parts.length - 1] || "";

  return { instruction, argIndex, partialWord };
}

// Create context-aware completion handler
export function createCompletionHandler(
  documents: TextDocuments<TextDocument>,
  getAnalysis: (uri: string) => AnalyzeResult | undefined,
) {
  const allProperties = getAllPropertyNames();

  return (params: CompletionParams): CompletionItem[] => {
    const document = documents.get(params.textDocument.uri);
    if (!document) return getBaseItems();

    const text = document.getText();
    const lines = text.split("\n");
    const line = params.position.line;
    const lineText = lines[line] || "";
    const ctx = parseCompletionContext(lineText, params.position.character);
    const analysis = getAnalysis(params.textDocument.uri);

    // Position 0: suggest instructions only
    if (ctx.argIndex === 0) {
      return Object.entries(INSTRUCTIONS).map(([name, instr]) => ({
        label: name,
        kind: CompletionItemKind.Keyword,
        detail: "Instruction",
        documentation: instr.description,
      }));
    }

    // After 'alias' keyword: suggest registers and devices for second arg
    if (ctx.instruction === "alias") {
      if (ctx.argIndex === 2) {
        const items: CompletionItem[] = [];
        for (const reg of REGISTERS) {
          items.push({ label: reg, kind: CompletionItemKind.Variable, detail: "Register" });
        }
        for (const dev of DEVICE_PINS) {
          items.push({ label: dev, kind: CompletionItemKind.Variable, detail: "Device" });
        }
        return items;
      }
      return [];
    }

    // After 'define' keyword: free text
    if (ctx.instruction === "define") {
      return [];
    }

    // After jump instructions: suggest labels
    if (ctx.instruction && JUMP_INSTRUCTIONS.has(ctx.instruction)) {
      if (analysis) {
        return Object.keys(analysis.labels).map((name) => ({
          label: name,
          kind: CompletionItemKind.Function,
          detail: "Label",
        }));
      }
      return [];
    }

    // After l/s instructions: suggest device properties
    if (ctx.instruction && DEVICE_PROPERTY_INSTRUCTIONS.has(ctx.instruction)) {
      if (ctx.argIndex === 3) {
        return allProperties.map((name) => ({
          label: name,
          kind: CompletionItemKind.Property,
          detail: "Device Property",
        }));
      }
    }

    // For other argument positions: suggest aliases, registers, devices, constants
    if (analysis) {
      const items: CompletionItem[] = [];

      for (const [name, value] of Object.entries(analysis.aliases)) {
        items.push({ label: name, kind: CompletionItemKind.Variable, detail: `Alias → ${value}` });
      }

      for (const reg of REGISTERS) {
        items.push({ label: reg, kind: CompletionItemKind.Variable, detail: "Register" });
      }

      for (const dev of DEVICE_PINS) {
        items.push({ label: dev, kind: CompletionItemKind.Variable, detail: "Device" });
      }

      if (ctx.instruction && DEVICE_PROPERTY_INSTRUCTIONS.has(ctx.instruction)) {
        for (const name of allProperties) {
          items.push({ label: name, kind: CompletionItemKind.Property, detail: "Device Property" });
        }
      }

      for (const name of Object.keys(CONSTS)) {
        items.push({ label: name, kind: CompletionItemKind.Constant, detail: "Constant" });
      }

      return items;
    }

    return getBaseItems();
  };
}

// Legacy export for backward compatibility
export function getCompletions(): CompletionItem[] {
  return getBaseItems();
}
