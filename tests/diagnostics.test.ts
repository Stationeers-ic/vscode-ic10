import { describe, expect, test } from "bun:test";
import { hasExactRange, toDiagnostic, toDiagnostics } from "../src/lsp/diagnostics";
import { parseLintingSettings, severityThresholdNumber } from "../src/lsp/lint-settings";

describe("IC10 diagnostics", () => {
  test("keeps a whole-line argument error at column zero in standard diagnostics", () => {
    const error = {
      line: 0,
      start: 0,
      length: 17,
      message: "Invalid count of arguments: 5 (expected: 3)",
      severity: "strong",
      code: "ARGUMENT_ERROR",
    };

    expect(hasExactRange(error)).toBe(true);
    expect(toDiagnostic(error)).toEqual({
      severity: 1,
      range: {
        start: { line: 0, character: 0 },
        end: { line: 0, character: 17 },
      },
      message: "Invalid count of arguments: 5 (expected: 3) [IC10 line 0]",
      source: "ic10",
      code: "ARGUMENT_ERROR",
    });
  });

  test("converts zero-length errors to a valid non-empty full-line range on the error line", () => {
    const text = "yield\nmove r0\nabc";
    const errors = [
      {
        line: 1,
        start: 0,
        length: 0,
        message: "Line-level problem",
        severity: "Critical",
        code: "ERR",
      },
    ];

    const diagnostics = toDiagnostics(errors, text, "error");
    expect(diagnostics).toHaveLength(1);
    expect(diagnostics[0].severity).toBe(1);
    expect(diagnostics[0].range).toEqual({
      start: { line: 1, character: 0 },
      end: { line: 1, character: 7 },
    });
    expect(diagnostics[0].message).toBe("Line-level problem [IC10 line 1]");

    // Empty line still gets character end >= 1 and keeps 0-based LSP line.
    const emptyLineDiag = toDiagnostic(
      { line: 2, start: 0, length: 0, message: "Empty", severity: "warning", code: "" },
      0,
    );
    expect(emptyLineDiag.range).toEqual({
      start: { line: 2, character: 0 },
      end: { line: 2, character: 1 },
    });
    expect(emptyLineDiag.message).toContain("[IC10 line 2]");
    const alreadyTagged = toDiagnostic(emptyLineDiagAsError());
    expect(alreadyTagged.message).toBe("Already tagged [IC10 line 0]");
  });

  test("filters diagnostics by configured severity threshold", () => {
    const errors = [
      { line: 0, start: 0, length: 2, message: "err", severity: "error", code: "E" },
      { line: 0, start: 3, length: 2, message: "warn", severity: "Warning", code: "W" },
      { line: 1, start: 0, length: 2, message: "info", severity: "information", code: "I" },
      { line: 1, start: 3, length: 2, message: "weak", severity: "weak", code: "H" },
    ];
    const text = "aa bb\ncc dd";

    expect(toDiagnostics(errors, text, "error").map((d) => d.message.split(" ")[0])).toEqual(["err"]);
    expect(toDiagnostics(errors, text, "warning").map((d) => d.severity)).toEqual([1, 2]);
    expect(toDiagnostics(errors, text, "information").map((d) => d.severity)).toEqual([1, 2, 3]);
    expect(toDiagnostics(errors, text, "hint").map((d) => d.severity)).toEqual([1, 2, 3, 4]);
    expect(toDiagnostics(errors, text, "error").every((d) => d.range.start.line <= 1)).toBe(true);
  });

  test("parses linting initialization and configuration shapes and threshold numbers", () => {
    const initial = { enabled: true, severity: "error" as const };
    expect(parseLintingSettings({ linting: { enabled: false, severity: "warning" } }, initial)).toEqual({
      enabled: false,
      severity: "warning",
    });
    expect(
      parseLintingSettings({ settings: { ic10: { linting: { enabled: false, severity: "hint" } } } }, initial),
    ).toEqual({ enabled: false, severity: "hint" });
    expect(parseLintingSettings({ "ic10.linting.enabled": false, "ic10.linting.severity": "bad" }, initial)).toEqual({
      enabled: false,
      severity: "error",
    });
    expect(severityThresholdNumber("error")).toBe(1);
    expect(severityThresholdNumber("hint")).toBe(4);
  });
});

function emptyLineDiagAsError() {
  return { line: 0, start: 0, length: 0, message: "Already tagged [IC10 line 0]", severity: "error", code: "" };
}
