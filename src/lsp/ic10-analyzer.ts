// IC10 Analyzer - analyzes IC10 code using @stationeers-ic/ic10
import { Chip, Housing, Ic10Runner, Languages, Network, ValidateIc10Runner, i18n } from "@stationeers-ic/ic10";

let i18nInitialized = false;
let currentLocale = "en";

async function ensureI18nInitialized(locale = "en") {
  // Re-initialize if locale changed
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
