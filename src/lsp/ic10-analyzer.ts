// IC10 Analyzer - analyzes IC10 code using @stationeers-ic/ic10
import { Chip, Housing, Ic10Runner, Network, ValidateIc10Runner } from "@stationeers-ic/ic10";

interface AnalyzeResult {
  aliases: Record<string, string>;
  labels: Record<string, number>;
  defines: Record<string, string>;
  errors: AnalyzeError[];
}

interface AnalyzeError {
  line: number;
  start: number;
  length: number;
  message: string;
  severity: string;
  code: string;
}

export async function analyzeCode(code: string): Promise<AnalyzeResult> {
  const result: AnalyzeResult = {
    aliases: {},
    labels: {},
    defines: {},
    errors: [],
  };

  try {
    // First, validate the code
    const validationErrors = await ValidateIc10Runner.validate(code);
    for (const error of validationErrors) {
      result.errors.push({
        line: error.line || 0,
        start: error.start || 0,
        length: error.length || 0,
        message: error.message || "Unknown error",
        severity: error.severity || "error",
        code: error.code || "",
      });
    }

    // Create environment
    const network = new Network();
    const chip = new Chip({ id: 0, ic10Code: code, register_length: 18, stack_length: 512 });
    const housing = new Housing({ hash: 125, network, chip });

    const runner = new Ic10Runner({ housing });

    // Run sandbox first
    await runner.run();

    // Then run real context
    runner.switchContext();
    await runner.run();

    // Get sandbox context for aliases and labels
    const sandbox = runner.contextSwitcher.getContext("sandbox");
    const chipDefines = sandbox.$housing?.chip?.defines;

    // Extract aliases
    for (const [name, define] of chipDefines ?? []) {
      if (define.type === "alias") {
        result.aliases[name] = String(define.value);
      } else if (define.type === "define") {
        result.defines[name] = String(define.value);
      } else if (define.type === "label") {
        result.labels[name] = Number(define.value);
      }
    }
  } catch (e: any) {
    if (e.line !== undefined) {
      result.errors.push({
        line: e.line || 0,
        start: e.start || 0,
        length: e.length || 0,
        message: e.message || "Unknown error",
        severity: e.severity || "error",
        code: e.code || "",
      });
    } else {
      result.errors.push({
        line: 0,
        start: 0,
        length: 0,
        message: e.message || "Unknown error",
        severity: "error",
        code: "",
      });
    }
  }

  return result;
}

export type { AnalyzeResult, AnalyzeError };
