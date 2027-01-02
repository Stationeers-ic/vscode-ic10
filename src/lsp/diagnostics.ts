import { type Diagnostic, DiagnosticSeverity } from "vscode-languageserver/node";

import type { AnalyzeError } from "./ic10-analyzer";
import { type LintSeverity, severityThresholdNumber } from "./lint-settings";

export function hasExactRange(error: AnalyzeError): boolean {
  return error.start !== undefined && error.start >= 0 && error.length !== undefined && error.length > 0;
}

function mapSeverity(value: string): DiagnosticSeverity {
  switch (value.toLowerCase()) {
    case "error":
    case "strong":
    case "critical":
      return DiagnosticSeverity.Error;
    case "warning":
    case "warn":
      return DiagnosticSeverity.Warning;
    case "information":
    case "info":
      return DiagnosticSeverity.Information;
    case "weak":
    case "hint":
      return DiagnosticSeverity.Hint;
    default:
      return DiagnosticSeverity.Warning;
  }
}

export function toDiagnostic(error: AnalyzeError, lineLength?: number): Diagnostic {
  const severity = mapSeverity(error.severity || "error");
  const line = Math.max(0, error.line ?? 0);
  const range =
    error.length !== undefined && error.length > 0
      ? {
          start: { line, character: Math.max(0, error.start ?? 0) },
          end: { line, character: Math.max(0, error.start ?? 0) + error.length },
        }
      : {
          start: { line, character: 0 },
          end: { line, character: Math.max(1, lineLength ?? 1) },
        };

  const suffix = `[IC10 line ${line}]`;
  const message = error.message.includes(suffix) ? error.message : `${error.message} ${suffix}`;

  return {
    severity,
    range,
    message,
    source: "ic10",
    code: error.code || undefined,
  };
}

export function toDiagnostics(
  errors: AnalyzeError[],
  text: string,
  severityThreshold: LintSeverity | number = "error",
): Diagnostic[] {
  const lines = text.split("\n");
  const threshold = severityThresholdNumber(severityThreshold);
  const diagnostics: Diagnostic[] = [];

  for (const error of errors) {
    const diagnostic = toDiagnostic(error, lines[error.line]?.length);
    if ((diagnostic.severity ?? DiagnosticSeverity.Warning) <= threshold) {
      diagnostics.push(diagnostic);
    }
  }

  return diagnostics;
}
