// IC10 Analyzer - analyzes IC10 code using @stationeers-ic/ic10
// Provides sandbox-only code validation, alias/label extraction, and error detection.
import { Chip, Housing, type Ic10Error, Ic10Runner, Network, ValidateIc10Runner } from "@stationeers-ic/ic10";

import { ensureI18nInitialized } from "./helpers";

export interface AnalyzeResult {
  aliases: Record<string, string>;
  labels: Record<string, number>;
  defines: Record<string, string>;
  errors: AnalyzeError[];
}

export interface AnalyzeError {
  line: number;
  start: number;
  length: number;
  message: string;
  severity: string;
  code: string;
}

type ErrorLocationLike = Pick<Ic10Error, "line" | "start" | "length" | "originalText">;

// Resolve the 0-based source line for an error. Prefer emulator line info, verify exact argument
// substring on that line, then search outward so repeated tokens never collapse onto line 0.
export function findErrorLineFromSource(lines: string[], error: ErrorLocationLike): number | undefined {
  const start = error.start ?? 0;
  const length = error.length ?? 0;
  const hasText = typeof error.originalText === "string" && error.originalText.length > 0 && length > 0;
  const matchesAt = (index: number): boolean => {
    if (!hasText || index < 0 || index >= lines.length) return false;
    if (start < 0 || start + length > lines[index].length) return false;
    return lines[index].substring(start, start + length) === error.originalText;
  };

  if (error.line !== undefined && Number.isInteger(error.line)) {
    if (matchesAt(error.line)) return error.line;
    if (!hasText && error.line >= 0 && error.line < lines.length) return error.line;

    // Search outward from the reported line before trying a global first match.
    for (let distance = 1; distance < lines.length; distance++) {
      const forward = error.line + distance;
      if (forward < lines.length && matchesAt(forward)) return forward;
      const backward = error.line - distance;
      if (backward >= 0 && matchesAt(backward)) return backward;
    }

    if (error.line >= 0 && error.line < lines.length) return error.line;
  }

  if (hasText) {
    for (let i = 0; i < lines.length; i++) {
      if (matchesAt(i)) return i;
    }
  }

  return undefined;
}

function toAnalyzeError(lines: string[], error: Ic10Error): AnalyzeError {
  return {
    line: findErrorLineFromSource(lines, error) ?? 0,
    start: error.start ?? 0,
    length: error.length ?? 0,
    message: error.message || "Unknown error",
    severity: error.severity || "error",
    code: error.code || "",
  };
}

function toThrownError(lines: string[], e: unknown): AnalyzeError {
  const err = e as Partial<Ic10Error> & { message?: unknown };
  const rawLine = typeof err?.line === "number" ? err.line : undefined;
  const resolved =
    findErrorLineFromSource(lines, {
      line: rawLine,
      start: typeof err?.start === "number" ? err.start : undefined,
      length: typeof err?.length === "number" ? err.length : undefined,
      originalText: typeof err?.originalText === "string" ? err.originalText : undefined,
    }) ?? (rawLine !== undefined && rawLine >= 0 ? rawLine : 0);
  const start = typeof err?.start === "number" ? err.start : 0;
  const length = typeof err?.length === "number" ? err.length : 0;
  return {
    line: resolved,
    start,
    length,
    message: typeof err?.message === "string" && err.message ? err.message : String(e ?? "Unknown error"),
    severity: typeof err?.severity === "string" ? err.severity : "error",
    code: typeof err?.code === "string" ? err.code : "",
  };
}

export async function analyzeCode(code: string, locale = "en"): Promise<AnalyzeResult> {
  const result: AnalyzeResult = {
    aliases: {},
    labels: {},
    defines: {},
    errors: [],
  };
  const lines = code.split("\n");

  try {
    await ensureI18nInitialized(locale);
  } catch {
    // Continue analysis even if locale initialization fails.
  }

  // Bounded sandbox validation pass for error collection.
  try {
    const validationErrors = await ValidateIc10Runner.validate(code);
    for (const error of validationErrors) {
      result.errors.push(toAnalyzeError(lines, error));
    }
  } catch (e) {
    if (result.errors.length === 0 && e) {
      result.errors.push(toThrownError(lines, e));
    }
  }

  // Single bounded sandbox pass to populate defines/aliases/labels. Never switch to real context.
  const network = new Network();
  const chip = new Chip({ id: 0, ic10Code: code, register_length: 18, stack_length: 512 });
  const housing = new Housing({ hash: 2037291645, network, chip });
  const runner = new Ic10Runner({ housing });

  try {
    await runner.run();
  } catch {
    // Sandbox halts (e.g. jump limit or halted instruction) may still leave partial defines intact.
  } finally {
    try {
      const sandbox = runner.contextSwitcher.getContext("sandbox");
      const chipDefines = sandbox?.$housing?.chip?.defines ?? (chip as any).defines;
      for (const [name, define] of (chipDefines as Map<string, { type: string; value: unknown }>) ?? []) {
        if (define.type === "alias") {
          result.aliases[name] = String(define.value);
        } else if (define.type === "define") {
          result.defines[name] = String(define.value);
        } else if (define.type === "label") {
          result.labels[name] = Number(define.value);
        }
      }
    } catch {
      // Symbol extraction failure must not discard already collected diagnostics.
    }
  }

  return result;
}
