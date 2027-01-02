import { describe, expect, test } from "bun:test";
import { shouldStartLanguageClient } from "../src/lazy-client";

describe("Lazy language client startup decision", () => {
  test("starts immediately only when a matching open document exists", () => {
    expect(shouldStartLanguageClient("ic10", [])).toBe(false);
    expect(shouldStartLanguageClient("ic10", ["icx", "json"])).toBe(false);
    expect(shouldStartLanguageClient("ic10", ["json", "ic10"])).toBe(true);
    expect(shouldStartLanguageClient("icx", ["icx"])).toBe(true);
  });

  test("never double-starts an already started client on later document opens", () => {
    expect(shouldStartLanguageClient("ic10", ["ic10"], true)).toBe(false);
    expect(shouldStartLanguageClient("icx", ["icx"], true)).toBe(false);
  });
});
