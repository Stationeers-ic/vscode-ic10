import * as path from "node:path";
import { type Diagnostic, DiagnosticSeverity } from "vscode-languageserver";
import type { TextDocument } from "vscode-languageserver-textdocument";

// Load instruction names from @stationeers-ic/ic10 package, fallback to hardcoded list.
// The package's "exports" field doesn't expose subpaths, so we use a filesystem path.
let VALID_INSTRUCTIONS: Set<string>;
try {
  const instructionsPath = path.join(
    __dirname,
    "..",
    "..",
    "node_modules",
    "@stationeers-ic",
    "ic10",
    "dist",
    "Defines",
    "instructions.js",
  );
  const mod = require(instructionsPath);
  if (mod?.INSTRUCTIONS) {
    VALID_INSTRUCTIONS = new Set(Object.keys(mod.INSTRUCTIONS));
  } else {
    throw new Error("INSTRUCTIONS not found");
  }
} catch {
  VALID_INSTRUCTIONS = new Set([
    "abs",
    "acos",
    "add",
    "alias",
    "and",
    "asin",
    "atan",
    "atan2",
    "bap",
    "bapal",
    "bapz",
    "bapzal",
    "bdns",
    "bdnsal",
    "bdnvl",
    "bdnvs",
    "bdse",
    "bdseal",
    "beq",
    "beqal",
    "beqz",
    "beqzal",
    "bge",
    "bgeal",
    "bgez",
    "bgezal",
    "bgt",
    "bgtal",
    "bgtz",
    "bgtzal",
    "ble",
    "bleal",
    "blez",
    "blezal",
    "blt",
    "bltal",
    "bltz",
    "bltzal",
    "bna",
    "bnaal",
    "bnan",
    "bnaz",
    "bnazal",
    "bne",
    "bneal",
    "bnez",
    "bnezal",
    "brap",
    "brapz",
    "brdns",
    "brdse",
    "breq",
    "breqz",
    "brge",
    "brgez",
    "brgt",
    "brgtz",
    "brle",
    "brlez",
    "brlt",
    "brltz",
    "brna",
    "brnan",
    "brnaz",
    "brne",
    "brnez",
    "ceil",
    "clr",
    "clrd",
    "cos",
    "define",
    "div",
    "exp",
    "ext",
    "floor",
    "get",
    "getd",
    "hcf",
    "ins",
    "j",
    "jal",
    "jr",
    "l",
    "label",
    "lb",
    "lbn",
    "lbns",
    "lbs",
    "ld",
    "lerp",
    "log",
    "lr",
    "ls",
    "max",
    "min",
    "mod",
    "move",
    "mul",
    "nor",
    "not",
    "or",
    "peek",
    "poke",
    "pop",
    "pow",
    "push",
    "put",
    "putd",
    "rand",
    "rmap",
    "round",
    "s",
    "sap",
    "sapz",
    "sb",
    "sbn",
    "sbs",
    "sd",
    "sdns",
    "sdse",
    "select",
    "seq",
    "seqz",
    "sge",
    "sgez",
    "sgt",
    "sgtz",
    "sin",
    "sla",
    "sle",
    "sleep",
    "slez",
    "sll",
    "slt",
    "sltz",
    "sna",
    "snan",
    "snanz",
    "snaz",
    "sne",
    "snez",
    "sqrt",
    "sra",
    "srl",
    "ss",
    "sub",
    "tan",
    "trunc",
    "xor",
    "yield",
  ]);
}

// Valid register names
const VALID_REGISTERS = new Set([...Array.from({ length: 18 }, (_, i) => `r${i}`), "sp", "ra"]);

// Valid device references
const VALID_DEVICES = new Set(["d0", "d1", "d2", "d3", "d4", "d5", "db"]);

export function validateDocument(document: TextDocument): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const text = document.getText();
  const lines = text.split("\n");

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // Skip empty lines and comments
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }

    // Remove inline comments
    const codePart = trimmed.split("#")[0].trim();
    if (!codePart) {
      continue;
    }

    const parts = codePart.split(/\s+/);
    const instruction = parts[0].toLowerCase();

    // Check if instruction is valid
    if (!VALID_INSTRUCTIONS.has(instruction)) {
      diagnostics.push({
        severity: DiagnosticSeverity.Error,
        range: {
          start: { line: i, character: line.indexOf(parts[0]) },
          end: { line: i, character: line.indexOf(parts[0]) + parts[0].length },
        },
        message: `Unknown instruction: ${parts[0]}`,
        source: "ic10",
      });
    }

    // Check for basic syntax issues
    if (parts.length === 1 && !["hcf", "yield"].includes(instruction)) {
      diagnostics.push({
        severity: DiagnosticSeverity.Warning,
        range: {
          start: { line: i, character: 0 },
          end: { line: i, character: line.length },
        },
        message: `Instruction "${instruction}" requires arguments`,
        source: "ic10",
      });
    }
  }

  return diagnostics;
}
