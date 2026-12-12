import { describe, expect, test } from "bun:test";
import { AutoOpenGuard } from "../src/editor/auto-open";

describe("AutoOpenGuard", () => {
  test("suppresses auto-open once for the explicitly selected JSON editor", () => {
    const guard = new AutoOpenGuard();
    guard.suppress("file:///test.ic.json");

    expect(guard.consume("file:///test.ic.json")).toBe(true);
    expect(guard.consume("file:///test.ic.json")).toBe(false);
    expect(guard.consume("file:///other.ic.json")).toBe(false);
  });

  test("remembers that the document already used the visual editor", () => {
    const guard = new AutoOpenGuard();
    const uri = "file:///test.ic.json";

    expect(guard.wasVisual(uri)).toBe(false);
    guard.markVisual(uri);
    expect(guard.wasVisual(uri)).toBe(true);
    expect(guard.wasVisual("file:///other.ic.json")).toBe(false);
  });

  test("does not suppress a later unrelated opening after the timeout", async () => {
    const guard = new AutoOpenGuard(5);
    guard.suppress("file:///test.ic.json");

    await new Promise((resolve) => setTimeout(resolve, 15));

    expect(guard.consume("file:///test.ic.json")).toBe(false);
  });
});
