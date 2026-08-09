import * as path from "node:path";
import { type CompletionItem, CompletionItemKind } from "vscode-languageserver";

// Try to load instructions from @stationeers-ic/ic10 package.
// The full package can't be CJS-required (has "type": "module"),
// but Defines/instructions.js is a standalone file that loads fine.
// We use a filesystem path because the package's "exports" field doesn't expose subpaths.
let INSTRUCTIONS: { name: string; description: string }[] = [];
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
    INSTRUCTIONS = Object.values(mod.INSTRUCTIONS) as { name: string; description: string }[];
  }
} catch {
  // Fallback: hardcoded list if package is unavailable
  INSTRUCTIONS = [
    { name: "abs", description: "Register = the absolute value of a" },
    { name: "acos", description: "Returns the cosine of the specified angle (radians)" },
    { name: "add", description: "Register = a + b" },
    { name: "alias", description: "Labels register or device reference with name" },
    { name: "and", description: "Performs a bitwise logical AND operation" },
    { name: "asin", description: "Returns the angle (radians) whose sine is the specified value" },
    { name: "atan", description: "Returns the angle (radians) whose tan is the specified value" },
    { name: "atan2", description: "Returns the angle (radians) whose tangent is the quotient of two values" },
    { name: "bap", description: "Branch if approximately equal" },
    { name: "bapal", description: "Branch if approximately equal and link" },
    { name: "bapz", description: "Branch if approximately zero" },
    { name: "bapzal", description: "Branch if approximately zero and link" },
    { name: "bdns", description: "Branch if device not set" },
    { name: "bdnsal", description: "Branch if device not set and link" },
    { name: "bdnvl", description: "Branch if device not valid for load" },
    { name: "bdnvs", description: "Branch if device not valid for store" },
    { name: "bdse", description: "Branch if device set" },
    { name: "bdseal", description: "Branch if device set and link" },
    { name: "beq", description: "Branch if equal" },
    { name: "beqal", description: "Branch if equal and link" },
    { name: "beqz", description: "Branch if equal to zero" },
    { name: "beqzal", description: "Branch if equal to zero and link" },
    { name: "bge", description: "Branch if greater or equal" },
    { name: "bgeal", description: "Branch if greater or equal and link" },
    { name: "bgez", description: "Branch if greater or equal to zero" },
    { name: "bgezal", description: "Branch if greater or equal to zero and link" },
    { name: "bgt", description: "Branch if greater than" },
    { name: "bgtal", description: "Branch if greater than and link" },
    { name: "bgtz", description: "Branch if greater than zero" },
    { name: "bgtzal", description: "Branch if greater than zero and link" },
    { name: "ble", description: "Branch if less or equal" },
    { name: "bleal", description: "Branch if less or equal and link" },
    { name: "blez", description: "Branch if less or equal to zero" },
    { name: "blezal", description: "Branch if less or equal to zero and link" },
    { name: "blt", description: "Branch if less than" },
    { name: "bltal", description: "Branch if less than and link" },
    { name: "bltz", description: "Branch if less than zero" },
    { name: "bltzal", description: "Branch if less than zero and link" },
    { name: "bna", description: "Branch if not approximately equal" },
    { name: "bnaal", description: "Branch if not approximately equal and link" },
    { name: "bnan", description: "Branch if NaN" },
    { name: "bnaz", description: "Branch if not approximately zero" },
    { name: "bnazal", description: "Branch if not approximately zero and link" },
    { name: "bne", description: "Branch if not equal" },
    { name: "bneal", description: "Branch if not equal and link" },
    { name: "bnez", description: "Branch if not equal to zero" },
    { name: "bnezal", description: "Branch if not equal to zero and link" },
    { name: "brap", description: "Relative branch if approximately equal" },
    { name: "brapz", description: "Relative branch if approximately zero" },
    { name: "brdns", description: "Relative branch if device not set" },
    { name: "brdse", description: "Relative branch if device set" },
    { name: "breq", description: "Relative branch if equal" },
    { name: "breqz", description: "Relative branch if equal to zero" },
    { name: "brge", description: "Relative branch if greater or equal" },
    { name: "brgez", description: "Relative branch if greater or equal to zero" },
    { name: "brgt", description: "Relative branch if greater than" },
    { name: "brgtz", description: "Relative branch if greater than zero" },
    { name: "brle", description: "Relative branch if less or equal" },
    { name: "brlez", description: "Relative branch if less or equal to zero" },
    { name: "brlt", description: "Relative branch if less than" },
    { name: "brltz", description: "Relative branch if less than zero" },
    { name: "brna", description: "Relative branch if not approximately equal" },
    { name: "brnan", description: "Relative branch if NaN" },
    { name: "brnaz", description: "Relative branch if not approximately zero" },
    { name: "brne", description: "Relative branch if not equal" },
    { name: "brnez", description: "Relative branch if not equal to zero" },
    { name: "ceil", description: "Register = smallest integer greater than a" },
    { name: "clr", description: "Clears the stack memory for the provided device" },
    { name: "clrd", description: "Clears the stack memory of device by direct ID" },
    { name: "cos", description: "Returns the cosine of the specified angle (radians)" },
    { name: "define", description: "Creates a label that will be replaced with the provided value" },
    { name: "div", description: "Register = a / b" },
    { name: "exp", description: "Register = exp(a)" },
    { name: "ext", description: "Extracts a bit field from a" },
    { name: "floor", description: "Register = largest integer less than a" },
    { name: "get", description: "Reads the stack value at the provided address" },
    { name: "getd", description: "Reads stack value by direct device ID" },
    { name: "hcf", description: "Halt and catch fire" },
    { name: "ins", description: "Inserts a bit field into the provided register" },
    { name: "j", description: "Jump execution to line a" },
    { name: "jal", description: "Jump and link - stores next line in ra" },
    { name: "jr", description: "Relative jump to line a" },
    { name: "l", description: "Loads device LogicType to register" },
    { name: "label", description: "DEPRECATED - Labels device reference with name" },
    { name: "lb", description: "Loads from batch of devices by type hash" },
    { name: "lbn", description: "Loads from batch by type and name hash" },
    { name: "lbns", description: "Loads slot from batch by type and name hash" },
    { name: "lbs", description: "Loads slot from batch by type hash" },
    { name: "ld", description: "Loads by direct device ID reference" },
    { name: "lerp", description: "Linear interpolation between a and b" },
    { name: "log", description: "Register = log(a)" },
    { name: "lr", description: "Loads reagent from device" },
    { name: "ls", description: "Loads slot LogicSlotType on device" },
    { name: "max", description: "Register = max of a or b" },
    { name: "min", description: "Register = min of a or b" },
    { name: "mod", description: "Register = a mod b (NOT a % b)" },
    { name: "move", description: "Register = provided value" },
    { name: "mul", description: "Register = a * b" },
    { name: "nor", description: "Bitwise logical NOR operation" },
    { name: "not", description: "Bitwise logical NOT operation" },
    { name: "or", description: "Bitwise logical OR operation" },
    { name: "peek", description: "Register = value at top of stack" },
    { name: "poke", description: "Stores value at provided address in stack" },
    { name: "pop", description: "Register = value at top of stack, decrements sp" },
    { name: "pow", description: "Register = a raised to power b" },
    { name: "push", description: "Pushes value to stack at sp and increments sp" },
    { name: "put", description: "Writes value to stack at provided address" },
    { name: "putd", description: "Writes to stack by direct device ID" },
    { name: "rand", description: "Register = random value 0 <= x < 1" },
    { name: "rmap", description: "Store prefab hash for reagent hash" },
    { name: "round", description: "Register = a rounded to nearest integer" },
    { name: "s", description: "Stores register value to LogicType on device" },
    { name: "sap", description: "Register = 1 if approximately equal, otherwise 0" },
    { name: "sapz", description: "Register = 1 if approximately zero, otherwise 0" },
    { name: "sb", description: "Stores to batch of devices by type hash" },
    { name: "sbn", description: "Stores to batch by type and name hash" },
    { name: "sbs", description: "Stores slot to batch by type hash" },
    { name: "sd", description: "Stores by direct device ID reference" },
    { name: "sdns", description: "Register = 1 if device not set, otherwise 0" },
    { name: "sdse", description: "Register = 1 if device set, otherwise 0" },
    { name: "select", description: "Register = b if a is non-zero, otherwise c" },
    { name: "seq", description: "Register = 1 if a == b, otherwise 0" },
    { name: "seqz", description: "Register = 1 if a == 0, otherwise 0" },
    { name: "sge", description: "Register = 1 if a >= b, otherwise 0" },
    { name: "sgez", description: "Register = 1 if a >= 0, otherwise 0" },
    { name: "sgt", description: "Register = 1 if a > b, otherwise 0" },
    { name: "sgtz", description: "Register = 1 if a > 0, otherwise 0" },
    { name: "sin", description: "Returns the sine of the specified angle (radians)" },
    { name: "sla", description: "Arithmetic left shift" },
    { name: "sle", description: "Register = 1 if a <= b, otherwise 0" },
    { name: "sleep", description: "Pauses execution for a seconds" },
    { name: "slez", description: "Register = 1 if a <= 0, otherwise 0" },
    { name: "sll", description: "Logical left shift" },
    { name: "slt", description: "Register = 1 if a < b, otherwise 0" },
    { name: "sltz", description: "Register = 1 if a < 0, otherwise 0" },
    { name: "sna", description: "Register = 1 if not approximately equal, otherwise 0" },
    { name: "snan", description: "Register = 1 if NaN, otherwise 0" },
    { name: "snanz", description: "Register = 0 if NaN, otherwise 1" },
    { name: "snaz", description: "Register = 1 if |a| > epsilon, otherwise 0" },
    { name: "sne", description: "Register = 1 if a != b, otherwise 0" },
    { name: "snez", description: "Register = 1 if a != 0, otherwise 0" },
    { name: "sqrt", description: "Register = square root of a" },
    { name: "sra", description: "Arithmetic right shift" },
    { name: "srl", description: "Logical right shift" },
    { name: "ss", description: "Stores slot to device" },
    { name: "sub", description: "Register = a - b" },
    { name: "tan", description: "Returns the tan of the specified angle (radians)" },
    { name: "trunc", description: "Register = a with fractional part removed" },
    { name: "xor", description: "Bitwise logical XOR operation" },
    { name: "yield", description: "Pauses execution for 1 tick" },
  ];
}

const REGISTERS = Array.from({ length: 18 }, (_, i) => `r${i}`).concat(["sp", "ra"]);

const DEVICES = ["d0", "d1", "d2", "d3", "d4", "d5", "db"];

const CONSTANTS = ["nan", "pi", "e", "true", "false", "null"];

export function getCompletions(): CompletionItem[] {
  const items: CompletionItem[] = [];

  for (const inst of INSTRUCTIONS) {
    items.push({
      label: inst.name,
      kind: CompletionItemKind.Keyword,
      detail: "Instruction",
      documentation: inst.description,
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

  for (const c of CONSTANTS) {
    items.push({
      label: c,
      kind: CompletionItemKind.Constant,
      detail: "Constant",
    });
  }

  return items;
}
