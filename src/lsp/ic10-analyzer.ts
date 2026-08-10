// IC10 Analyzer - analyzes IC10 code using @stationeers-ic/ic10
// Provides code validation, alias/label extraction, and error detection
import {
  Chip,
  Housing,
  type Ic10Error,
  Ic10Runner,
  i18n,
  Languages,
  Network,
  ValidateIc10Runner,
} from "@stationeers-ic/ic10";

// i18n initialization state
let i18nInitialized = false;
let currentLocale = "en";

// Ensure i18n is initialized with the correct locale
async function ensureI18nInitialized(locale = "en"): Promise<void> {
  // Skip if already initialized with same locale
  if (i18nInitialized && currentLocale === locale) {
    return;
  }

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

// Analysis result interface
export interface AnalyzeResult {
  aliases: Record<string, string>;
  labels: Record<string, number>;
  defines: Record<string, string>;
  errors: AnalyzeError[];
}

// Error information interface
export interface AnalyzeError {
  line: number;
  start: number;
  length: number;
  message: string;
  severity: string;
  code: string;
}

// Find the source line number for an error by matching its argument position and text
// against the source code lines. Works around SandboxContext.addError() not calling setLine().
function findErrorLineFromSource(code: string, error: Ic10Error): number | undefined {
  if (error.start === undefined || error.originalText === undefined || error.length === undefined) {
    return undefined;
  }
  const lines = code.split("\n");
  for (let i = 0; i < lines.length; i++) {
    if (error.start + error.length <= lines[i].length) {
      const substr = lines[i].substring(error.start, error.start + error.length);
      if (substr === error.originalText) {
        return i;
      }
    }
  }
  return undefined;
}

// Analyze IC10 code - validates and extracts metadata
export async function analyzeCode(code: string, locale = "en"): Promise<AnalyzeResult> {
  const result: AnalyzeResult = {
    aliases: {},
    labels: {},
    defines: {},
    errors: [],
  };

  try {
    // Initialize i18n with the provided locale
    await ensureI18nInitialized(locale);

    // Validate code and collect errors
    const validationErrors = await ValidateIc10Runner.validate(code);
    for (const error of validationErrors) {
      let line = error.line;
      if (line === undefined) {
        // SandboxContext.addError() doesn't call setLine(), so line is unset.
        // Find the line by matching the argument's position and text in the source.
        line = findErrorLineFromSource(code, error);
      }

      result.errors.push({
        line: line ?? 0,
        start: error.start || 0,
        length: error.length || 0,
        message: error.message || "Unknown error",
        severity: error.severity || "error",
        code: error.code || "",
      });
    }

    // Create execution environment
    const network = new Network();
    const chip = new Chip({ id: 0, ic10Code: code, register_length: 18, stack_length: 512 });
    const housing = new Housing({ hash: 125, network, chip });
    const runner = new Ic10Runner({ housing });

    // Run in sandbox first, then switch to real context
    await runner.run();
    runner.switchContext();
    await runner.run();

    // Extract aliases, labels, and defines from sandbox context
    const sandbox = runner.contextSwitcher.getContext("sandbox");
    const chipDefines = sandbox.$housing?.chip?.defines;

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
    // Handle errors - both structured (with line info) and unstructured
    let line = e.line;
    if (line === undefined && e.start !== undefined && e.originalText !== undefined) {
      line = findErrorLineFromSource(code, e);
    }

    result.errors.push({
      line: line ?? 0,
      start: e.start || 0,
      length: e.length || 0,
      message: e.message || "Unknown error",
      severity: e.severity || "error",
      code: e.code || "",
    });
  }

  return result;
}
