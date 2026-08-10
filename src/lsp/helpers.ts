// Shared helpers for IC10 LSP - eliminates code duplication
import { CONSTS, DEVICES, INSTRUCTIONS } from "@stationeers-ic/ic10";

// ==================== Constants ====================

// Pre-defined registers (r0-r17, sp, ra)
export const REGISTERS = Array.from({ length: 18 }, (_, i) => `r${i}`).concat(["sp", "ra"]);

// Pre-defined device pins (d0-d5, db)
export const DEVICE_PINS = ["d0", "d1", "d2", "d3", "d4", "d5", "db"];

// Set of register names for fast lookup
export const REGISTER_SET = new Set(REGISTERS);

// Set of device pin names for fast lookup
export const DEVICE_PIN_SET = new Set(DEVICE_PINS);

// All LogicType property names from DEVICES (lowercase for case-insensitive matching)
export const ALL_LOGIC_TYPES: string[] = (() => {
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

// Set of property names (lowercase) for fast lookup
export const PROPERTIES_SET = new Set(ALL_LOGIC_TYPES.map((p) => p.toLowerCase()));

// Instruction set for fast lookup
export const INSTRUCTION_SET = new Set(Object.keys(INSTRUCTIONS));

// Constants set (lowercase) for fast lookup
export const CONSTANTS_SET = new Set(Object.keys(CONSTS).map((k) => k.toLowerCase()));

// INSTRUCTIONS map typed for convenience
export const INSTRUCTIONS_MAP = INSTRUCTIONS as Record<string, { name: string; description: string; example: string }>;

// ==================== Argument Calculator Types ====================

// Argument calculator types from @stationeers-ic/ic10
export type ArgCalc =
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
export function extractArgTypes(cls: { prototype: { argumentList: { toString(): string } } }): ArgCalc[] {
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

// Pre-computed argument types for all instructions
export const INSTRUCTION_ARG_CALCS = new Map<string, ArgCalc[]>();

// Build argument calculator map at module load time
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

// ==================== Line Parsing ====================

// Parse line context to determine instruction and argument position
export function parseLineContext(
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

// ==================== Word/Token Utilities ====================

// Get the word at a given position in a line
export function getWordAtPosition(line: string, character: number): { start: number; end: number } | null {
  if (character < 0 || character >= line.length) return null;

  let start = character;
  let end = character;

  while (start > 0 && /[a-zA-Z0-9_.]/.test(line[start - 1])) start--;
  while (end < line.length && /[a-zA-Z0-9_.]/.test(line[end])) end++;

  if (start === end) return null;
  return { start, end };
}

// Get word at position in multiline text (returns word string)
export function getWordAtTextPosition(text: string, line: number, character: number): string | null {
  const lines = text.split("\n");
  if (line < 0 || line >= lines.length) return null;

  const lineText = lines[line];
  if (character < 0 || character >= lineText.length) return null;

  let start = character;
  let end = character;

  while (start > 0 && /[a-zA-Z0-9_]/.test(lineText[start - 1])) {
    start--;
  }

  while (end < lineText.length && /[a-zA-Z0-9_]/.test(lineText[end])) {
    end++;
  }

  if (start === end) return null;
  return lineText.substring(start, end);
}

// Get word range at position in multiline text (returns {start, end})
export function getWordRangeAtTextPosition(
  text: string,
  line: number,
  character: number,
): { start: number; end: number } | null {
  const lines = text.split("\n");
  if (line < 0 || line >= lines.length) return null;

  const lineText = lines[line];
  if (character < 0 || character >= lineText.length) return null;

  let start = character;
  let end = character;

  while (start > 0 && /[a-zA-Z0-9_]/.test(lineText[start - 1])) {
    start--;
  }

  while (end < lineText.length && /[a-zA-Z0-9_]/.test(lineText[end])) {
    end++;
  }

  if (start === end) return null;
  return { start, end };
}

// ==================== Token Classification ====================

// Check if a token is a register (r0-r17, sp, ra)
export function isRegister(token: string): boolean {
  const lower = token.toLowerCase();
  return /^r\d+$/.test(lower) || lower === "sp" || lower === "ra";
}

// Check if a token is a device pin (d0-d5, db, drN, drrN)
export function isDevicePin(token: string): boolean {
  const lower = token.toLowerCase();
  return /^d\d+$/.test(lower) || lower === "db" || /^dr\d+$/.test(lower) || /^drr\d+$/.test(lower);
}

// Check if a token is a number (decimal, hex $FF, binary %1010)
export function isNumber(token: string): boolean {
  return /^\d+(\.\d+)?$/.test(token) || /^\$[0-9a-fA-F]+$/i.test(token) || /^%[01]+$/.test(token);
}

// Check if a token is a string function call (HASH(), STR())
export function isStringFunction(token: string): boolean {
  return /^HASH\(/i.test(token) || /^STR\(/i.test(token);
}

// ==================== Regex Utilities ====================

// Escape string for use in regex
export function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// ==================== Environment File Utilities ====================

// Find environment file (.ic.json) for a chip program
export function findEnvForChip(programPath: string, startDir: string): string {
  const path = require("node:path") as typeof import("node:path");
  const fs = require("node:fs") as typeof import("node:fs");

  const dir = path.dirname(programPath);
  const base = path.basename(programPath, ".ic10");
  const defaultPath = path.join(dir, `${base}.ic.json`);

  // If default path exists, use it
  if (fs.existsSync(defaultPath)) {
    return defaultPath;
  }

  // Search for .ic.json files that contain this chip
  const normalizedProgram = path.normalize(programPath);
  let currentDir = startDir;

  // Search up to 5 parent directories
  for (let i = 0; i < 5; i++) {
    const files = fs.readdirSync(currentDir).filter((f: string) => f.endsWith(".ic.json"));

    for (const file of files) {
      const envPath = path.join(currentDir, file);
      try {
        const content = fs.readFileSync(envPath, "utf-8");
        const env = JSON.parse(content);

        if (env.chips && Array.isArray(env.chips)) {
          for (const chip of env.chips) {
            if (chip.file) {
              const chipFilePath = path.resolve(currentDir, chip.file);

              if (fs.existsSync(chipFilePath) && path.normalize(chipFilePath) === normalizedProgram) {
                if (env.devices && Array.isArray(env.devices)) {
                  const hasHousing = env.devices.some(
                    (d: any) => d.chip === chip.id && d.PrefabName?.includes("Housing"),
                  );
                  if (hasHousing) {
                    return envPath;
                  }
                }
              }
            }
          }
        }
      } catch {
        // Skip invalid JSON files
      }
    }

    const parentDir = path.dirname(currentDir);
    if (parentDir === currentDir) break;
    currentDir = parentDir;
  }

  return defaultPath;
}

// ==================== i18n ====================

// i18n initialization state
let i18nInitialized = false;
let currentLocale = "en";

// Ensure i18n is initialized with the correct locale
export async function ensureI18nInitialized(locale = "en"): Promise<void> {
  if (i18nInitialized && currentLocale === locale) {
    return;
  }

  const { i18n, Languages } = require("@stationeers-ic/ic10");
  try {
    await i18n.init({
      lng: locale,
      fallbackLng: "en",
      debug: false,
      resources: Languages,
    });
    i18nInitialized = true;
    currentLocale = locale;
  } catch (e) {
    console.error("Failed to initialize i18n:", e);
  }
}
