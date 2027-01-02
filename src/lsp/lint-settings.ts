export type LintSeverity = "error" | "warning" | "information" | "hint";

export interface LintingSettings {
  enabled: boolean;
  severity: LintSeverity;
}

export const DEFAULT_LINTING_SETTINGS: LintingSettings = { enabled: true, severity: "error" };

export function normalizeLintSeverity(value: unknown): LintSeverity | undefined {
  if (typeof value !== "string") return undefined;
  const lower = value.toLowerCase();
  if (lower === "error" || lower === "warning" || lower === "information" || lower === "hint") {
    return lower;
  }
  return undefined;
}

// Supports initializationOptions ({ linting: { enabled, severity } }) and LSP configuration payloads
// (settings.ic10.linting.* or flat "ic10.linting.*" keys).
export function parseLintingSettings(source: unknown, current: LintingSettings): LintingSettings {
  if (!source || typeof source !== "object") return { ...current };
  let obj = source as Record<string, any>;
  if (obj.settings && typeof obj.settings === "object") obj = obj.settings as Record<string, any>;
  if (obj.ic10 && typeof obj.ic10 === "object") obj = obj.ic10 as Record<string, any>;

  const linting = obj.linting && typeof obj.linting === "object" ? (obj.linting as Record<string, any>) : undefined;
  const rawEnabled = linting?.enabled ?? obj["ic10.linting.enabled"];
  const rawSeverity = linting?.severity ?? obj["ic10.linting.severity"];

  return {
    enabled: typeof rawEnabled === "boolean" ? rawEnabled : current.enabled,
    severity: normalizeLintSeverity(rawSeverity) ?? current.severity,
  };
}

export function severityThresholdNumber(severity: LintSeverity | number): number {
  if (typeof severity === "number") return severity;
  switch (severity) {
    case "warning":
      return 2;
    case "information":
      return 3;
    case "hint":
      return 4;
    default:
      return 1;
  }
}
