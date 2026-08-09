// IC10 Analyzer - analyzes IC10 code using @stationeers-ic/ic10
import * as path from "node:path";

// Load the CJS build from the ic10 package
const ic10Path = path.join(__dirname, "..", "..", "node_modules", "@stationeers-ic", "ic10", "dist", "ic10.cjs");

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

let ic10Module: any = null;

function loadIC10() {
  if (ic10Module) {
    return ic10Module;
  }
  try {
    ic10Module = require(ic10Path);
    return ic10Module;
  } catch (e: any) {
    console.error("Failed to load IC10 package:", e.message);
    throw e;
  }
}

export async function analyzeCode(code: string): Promise<AnalyzeResult> {
  const result: AnalyzeResult = {
    aliases: {},
    labels: {},
    defines: {},
    errors: [],
  };

  try {
    const ic10 = loadIC10();
    const { Ic10Runner, Housing, Network, Chip, ValidateIc10Runner } = ic10;

    // First, validate the code
    if (ValidateIc10Runner) {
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
    const chipDefines = sandbox["$housing"].chip.defines;

    // Extract aliases
    for (const [name, define] of chipDefines) {
      if (define.type === "alias") {
        result.aliases[name] = define.value;
      } else if (define.type === "define") {
        result.defines[name] = define.value;
      } else if (define.type === "label") {
        result.labels[name] = define.value;
      }
    }

    // Get labels from context if available
    if (sandbox.labels) {
      for (const [name, line] of sandbox.labels) {
        result.labels[name] = line;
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
