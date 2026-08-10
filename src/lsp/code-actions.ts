// Code Actions provider - quick fixes and refactoring suggestions
import { CONSTS, INSTRUCTIONS } from "@stationeers-ic/ic10";
import type { Diagnostic } from "vscode-languageserver";
import type { TextDocument } from "vscode-languageserver-textdocument";
import type { AnalyzeResult } from "./ic10-analyzer";
import { findCloseMatches } from "./symbols";

const INSTRUCTION_NAMES = Object.keys(INSTRUCTIONS);
const _CONSTANT_NAMES = Object.keys(CONSTS);

// Pre-defined registers and devices
const REGISTERS = Array.from({ length: 18 }, (_, i) => `r${i}`).concat(["sp", "ra"]);
const DEVICES = ["d0", "d1", "d2", "d3", "d4", "d5", "db"];

export interface CodeAction {
  title: string;
  kind: string;
  diagnostics: Diagnostic[];
  newText: string;
  line: number;
  startChar: number;
  endChar: number;
}

// Extract plain text from diagnostic message
function getMessageText(diag: Diagnostic): string {
  if (typeof diag.message === "string") return diag.message;
  return diag.message.value || "";
}

// Generate code actions for a diagnostic
export function getCodeActions(
  document: TextDocument,
  diagnostics: Diagnostic[],
  analysis: AnalyzeResult,
): CodeAction[] {
  const actions: CodeAction[] = [];
  const text = document.getText();
  const lines = text.split("\n");

  for (const diag of diagnostics) {
    const line = diag.range.start.line;
    const lineText = lines[line];
    if (!lineText) continue;

    const msg = getMessageText(diag);

    // "Did you mean?" for misspelled instructions
    if (msg.includes("Unknown instruction") || msg.includes("unknown instruction")) {
      const word = extractWordAtRange(lineText, diag.range.start.character, diag.range.end.character);
      if (word) {
        const suggestions = findCloseMatches(word, INSTRUCTION_NAMES, 3, 3);
        for (const suggestion of suggestions) {
          actions.push({
            title: `Change to '${suggestion}'`,
            kind: "quickfix",
            diagnostics: [diag],
            newText: suggestion,
            line,
            startChar: diag.range.start.character,
            endChar: diag.range.end.character,
          });
        }
      }
    }

    // "Did you mean?" for misspelled aliases
    if (msg.includes("undefined") || msg.includes("Undefined") || msg.includes("not defined")) {
      const word = extractWordAtRange(lineText, diag.range.start.character, diag.range.end.character);
      if (word) {
        // Check aliases
        const aliasNames = Object.keys(analysis.aliases);
        const aliasSuggestions = findCloseMatches(word, aliasNames, 2, 3);
        for (const suggestion of aliasSuggestions) {
          actions.push({
            title: `Change to alias '${suggestion}'`,
            kind: "quickfix",
            diagnostics: [diag],
            newText: suggestion,
            line,
            startChar: diag.range.start.character,
            endChar: diag.range.end.character,
          });
        }

        // Check labels
        const labelNames = Object.keys(analysis.labels);
        const labelSuggestions = findCloseMatches(word, labelNames, 2, 3);
        for (const suggestion of labelSuggestions) {
          actions.push({
            title: `Change to label '${suggestion}'`,
            kind: "quickfix",
            diagnostics: [diag],
            newText: suggestion,
            line,
            startChar: diag.range.start.character,
            endChar: diag.range.end.character,
          });
        }

        // "Create alias" action
        if (aliasSuggestions.length === 0 && labelSuggestions.length === 0) {
          const registerOptions = REGISTERS.filter((r) => !Object.values(analysis.aliases).includes(r));
          const deviceOptions = DEVICES.filter((d) => !Object.values(analysis.aliases).includes(d));

          if (registerOptions.length > 0) {
            actions.push({
              title: `Create alias '${word}' for ${registerOptions[0]}`,
              kind: "quickfix",
              diagnostics: [diag],
              newText: `alias ${word} ${registerOptions[0]}\n`,
              line: 0,
              startChar: 0,
              endChar: 0,
            });
          }

          if (deviceOptions.length > 0) {
            actions.push({
              title: `Create alias '${word}' for ${deviceOptions[0]}`,
              kind: "quickfix",
              diagnostics: [diag],
              newText: `alias ${word} ${deviceOptions[0]}\n`,
              line: 0,
              startChar: 0,
              endChar: 0,
            });
          }
        }
      }
    }

    // "Add missing argument" for incomplete instructions
    if (msg.includes("argument") && msg.includes("missing")) {
      const parts = lineText.trim().split(/\s+/);
      const instrName = parts[0]?.toLowerCase();
      if (instrName && INSTRUCTION_NAMES.includes(instrName)) {
        const instr = (INSTRUCTIONS as Record<string, any>)[instrName];
        if (instr?.example) {
          const exampleParts = instr.example.split(/\s+/);
          const expectedArgs = exampleParts.length - 1;
          const currentArgs = parts.length - 1;
          if (currentArgs < expectedArgs) {
            const missingArgs = exampleParts.slice(currentArgs + 1).join(" ");
            actions.push({
              title: `Add missing arguments: ${missingArgs}`,
              kind: "quickfix",
              diagnostics: [diag],
              newText: `${lineText.trimEnd()} ${missingArgs}`,
              line,
              startChar: 0,
              endChar: lineText.length,
            });
          }
        }
      }
    }
  }

  return actions;
}

// Extract word at a specific range in a line
function extractWordAtRange(line: string, start: number, end: number): string | null {
  // Expand to word boundaries
  let s = start;
  let e = end;

  while (s > 0 && /[a-zA-Z0-9_]/.test(line[s - 1])) s--;
  while (e < line.length && /[a-zA-Z0-9_]/.test(line[e])) e++;

  if (s === e) return null;
  return line.substring(s, e);
}
