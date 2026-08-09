import { CONSTS, INSTRUCTIONS } from "@stationeers-ic/ic10";
import { type CompletionItem, CompletionItemKind } from "vscode-languageserver";

const REGISTERS = Array.from({ length: 18 }, (_, i) => `r${i}`).concat(["sp", "ra"]);

const DEVICES = ["d0", "d1", "d2", "d3", "d4", "d5", "db"];

export function getCompletions(): CompletionItem[] {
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

  for (const reg of REGISTERS) {
    items.push({
      label: reg,
      kind: CompletionItemKind.Variable,
      detail: "Register",
    });
  }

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

  return items;
}
