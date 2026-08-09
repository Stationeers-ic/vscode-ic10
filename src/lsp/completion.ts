// Completion provider - provides autocompletion items for IC10 code
// Includes instructions, registers, devices, and constants
import { CONSTS, INSTRUCTIONS } from "@stationeers-ic/ic10";
import { type CompletionItem, CompletionItemKind } from "vscode-languageserver";

// Pre-defined registers (r0-r17, sp, ra)
const REGISTERS = Array.from({ length: 18 }, (_, i) => `r${i}`).concat(["sp", "ra"]);

// Pre-defined devices (d0-d5, db)
const DEVICES = ["d0", "d1", "d2", "d3", "d4", "d5", "db"];

// Cache for completion items
let completionItems: CompletionItem[] | null = null;

// Get all completion items (cached after first call)
export function getCompletions(): CompletionItem[] {
  if (completionItems) {
    return completionItems;
  }

  const items: CompletionItem[] = [];

  // Add instructions from package
  for (const [name, instr] of Object.entries(INSTRUCTIONS)) {
    items.push({
      label: name,
      kind: CompletionItemKind.Keyword,
      detail: "Instruction",
      documentation: instr.description,
    });
  }

  // Add registers
  for (const reg of REGISTERS) {
    items.push({
      label: reg,
      kind: CompletionItemKind.Variable,
      detail: "Register",
    });
  }

  // Add devices
  for (const dev of DEVICES) {
    items.push({
      label: dev,
      kind: CompletionItemKind.Variable,
      detail: "Device",
    });
  }

  // Add constants from package
  for (const name of Object.keys(CONSTS)) {
    items.push({
      label: name,
      kind: CompletionItemKind.Constant,
      detail: "Constant",
    });
  }

  completionItems = items;
  return items;
}
