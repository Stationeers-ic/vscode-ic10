import { describe, expect, test } from "bun:test";
import { hasExactRange, toDiagnostic } from "../src/lsp/diagnostics";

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
      message: error.message,
      source: "ic10",
      code: "ARGUMENT_ERROR",
    });
  });
});
