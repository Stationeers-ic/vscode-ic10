import { describe, expect, test } from "bun:test";
import { extractPinAliases } from "../src/editor/pin-aliases";

describe("extractPinAliases", () => {
  test("returns empty map for empty or whitespace-only code", () => {
    expect(extractPinAliases("")).toEqual({});
    expect(extractPinAliases("   \n\n\t  ")).toEqual({});
  });

  test("maps device pin aliases and ignores registers, db, and non d0-d5 pins", () => {
    const code = [
      "alias Valve d0",
      "alias HotValve d1",
      "alias Temp r0",
      "alias DataBase db",
      "alias Pin6 d6",
      "alias Pin7 d7",
    ].join("\n");
    expect(extractPinAliases(code)).toEqual({ d0: ["Valve"], d1: ["HotValve"] });
  });

  test("handles case-insensitive ALIAS instruction and pin targets", () => {
    expect(extractPinAliases("ALIAS Valve D2\nAlias Second d4")).toEqual({
      d2: ["Valve"],
      d4: ["Second"],
    });
  });

  test("ignores full-line and inline comments and keeps # inside strings", () => {
    const code = [
      "# alias Fake d0",
      "   # alias AlsoFake d1",
      'l r0 HASH("a#b") # alias InlineFake d2',
      "alias Real d3 # trailing comment",
      'alias QuotedName "d4" # quotes around target are not a pin token',
    ].join("\r\n");
    expect(extractPinAliases(code)).toEqual({ d3: ["Real"] });
  });

  test("keeps multiple distinct aliases on one pin in deterministic order", () => {
    const code = "alias A d1\nalias B d1\nalias C d1\n";
    expect(extractPinAliases(code)).toEqual({ d1: ["A", "B", "C"] });
  });

  test("moves a redefined alias from its old pin to the new pin", () => {
    const code = "alias A d0\nalias B d0\nalias A d1\n";
    expect(extractPinAliases(code)).toEqual({ d0: ["B"], d1: ["A"] });

    expect(extractPinAliases("alias A d0\nalias A d1\n")).toEqual({ d1: ["A"] });
  });

  test("removes device pin alias when redefined to a non-device-pin target", () => {
    expect(extractPinAliases("alias A d0\nalias A r1\n")).toEqual({});
  });

  test("keeps alias names case-sensitive", () => {
    expect(extractPinAliases("alias valve d0\nalias Valve d0\n")).toEqual({
      d0: ["valve", "Valve"],
    });
  });
});
