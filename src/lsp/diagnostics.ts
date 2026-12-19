import { type Diagnostic, DiagnosticSeverity } from "vscode-languageserver/node";

import type { AnalyzeError } from "./ic10-analyzer";

export function hasExactRange(error: AnalyzeError): boolean {
  return error.start !== undefined && error.start >= 0 && error.length !== undefined && error.length > 0;
}

export function toDiagnostic(error: AnalyzeError): Diagnostic {
  let severity: DiagnosticSeverity = DiagnosticSeverity.Warning;
  if (error.severity === "error" || error.severity === "strong" || error.severity === "critical") {
    severity = DiagnosticSeverity.Error;
  } else if (error.severity === "weak") {
    severity = DiagnosticSeverity.Hint;
  }

  return {
    severity,
    range: {
      start: { line: error.line, character: error.start },
      end: { line: error.line, character: error.start + error.length },
    },
    message: error.message,
    source: "ic10",
    code: error.code || undefined,
  };
}
