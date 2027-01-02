import { describe, expect, test } from "bun:test";
import { buildSemanticTokens } from "../src/lsp/semantic-tokens";

type DecodedToken = {
  line: number;
  start: number;
  length: number;
  type: number;
  modifiers: number;
};

function decode(data: number[]): DecodedToken[] {
  const tokens: DecodedToken[] = [];
  let line = 0;
  let start = 0;
  for (let index = 0; index < data.length; index += 5) {
    const deltaLine = data[index];
    const deltaStart = data[index + 1];
    line += deltaLine;
    start = deltaLine === 0 ? start + deltaStart : deltaStart;
    tokens.push({
      line,
      start,
      length: data[index + 2],
      type: data[index + 3],
      modifiers: data[index + 4],
    });
  }
  return tokens;
}

const emptyAnalysis = () => ({ aliases: {}, labels: {}, defines: {}, errors: [] });

describe("IC10 semantic tokens", () => {
  test("distinguishes register aliases, device aliases and defined constants", () => {
    const text = [
      "alias Sensor d0",
      "alias RoomOccupied r0",
      "define Limit 100",
      "s Sensor On RoomOccupied",
      "move r1 Limit",
      "move sp 1",
    ].join("\n");
    const analysis = {
      aliases: {
        Sensor: "d0",
        RoomOccupied: "r0",
        sp: "r16",
        ra: "r17",
      },
      labels: {},
      defines: { Limit: "100" },
      errors: [],
    };

    const tokens = decode(buildSemanticTokens(text, analysis).data);
    const at = (line: number, start: number) => tokens.find((token) => token.line === line && token.start === start);

    expect(at(0, 6)).toMatchObject({ length: 6, type: 11, modifiers: 1 });
    expect(at(1, 6)).toMatchObject({ length: 12, type: 10, modifiers: 1 });
    expect(at(2, 7)).toMatchObject({ length: 5, type: 8, modifiers: 1 });
    expect(at(3, 2)).toMatchObject({ length: 6, type: 11, modifiers: 0 });
    expect(at(3, 12)).toMatchObject({ length: 12, type: 10, modifiers: 0 });
    expect(at(4, 8)).toMatchObject({ length: 5, type: 8, modifiers: 0 });
    expect(at(5, 5)).toMatchObject({ length: 2, type: 1, modifiers: 0 });
  });

  test("distinguishes HASH/STR builtins from their string arguments", () => {
    const text = 'sbn HASH("Furnace") STR("Hello") On 1';
    const tokens = decode(buildSemanticTokens(text, emptyAnalysis()).data);
    const at = (start: number) => tokens.find((token) => token.line === 0 && token.start === start);

    expect(at(4)).toMatchObject({ length: 4, type: 12 });
    expect(at(9)).toMatchObject({ length: 9, type: 9 });
    expect(at(20)).toMatchObject({ length: 3, type: 12 });
    expect(at(24)).toMatchObject({ length: 7, type: 9 });
  });

  test("keeps code tokens on inline-comment lines and emits comment token last", () => {
    const text = "alias Valve d0 # alias Valve r1";
    const analysis = { ...emptyAnalysis(), aliases: { Valve: "d0" } };
    const tokens = decode(buildSemanticTokens(text, analysis).data);

    const lineTokens = tokens.filter((t) => t.line === 0);
    expect(lineTokens.some((t) => t.type === 0 && t.start === 0)).toBe(true); // instruction alias
    expect(lineTokens.some((t) => t.type === 11 && t.start === 6)).toBe(true); // Valve -> DEVICE_ALIAS
    expect(lineTokens.some((t) => t.type === 6 && t.start === 15)).toBe(true); // comment suffix
    // Only one comment token and no register tokens from inside the comment text.
    expect(lineTokens.filter((t) => t.type === 6)).toHaveLength(1);
    expect(lineTokens.filter((t) => t.type === 1)).toHaveLength(0);
    // All token positions strictly ordered / non-overlapping.
    for (let i = 1; i < lineTokens.length; i++) {
      expect(lineTokens[i].start).toBeGreaterThanOrEqual(lineTokens[i - 1].start + lineTokens[i - 1].length);
    }
  });

  test("emits LABEL tokens for jump targets and label declarations, handles # in strings", () => {
    const text = ['target: j target # go', 'sbn HASH("a#b") r0 On r1'].join("\n");
    const analysis = { ...emptyAnalysis(), labels: { target: 0 } };
    const tokens = decode(buildSemanticTokens(text, analysis).data);

    const labelTokens = tokens.filter((t) => t.type === 4);
    expect(labelTokens.some((t) => t.line === 0 && t.start === 0 && t.length === 6)).toBe(true);
    expect(labelTokens.some((t) => t.line === 0 && t.start === 10 && t.length === 6)).toBe(true);

    // String with # inside must NOT produce a comment token on that line.
    expect(tokens.some((t) => t.line === 1 && t.type === 6)).toBe(false);
    expect(tokens.some((t) => t.line === 1 && t.type === 12)).toBe(true);
    expect(tokens.some((t) => t.line === 1 && t.type === 9)).toBe(true);
  });

  test("matches aliases case-sensitively and colors properties only at logic/slot positions", () => {
    const text = ["alias Valve d0", "move r0 valve", "l r0 d0 Temperature", "move r0 Temperature"].join("\n");
    const analysis = { ...emptyAnalysis(), aliases: { Valve: "d0" } };
    const tokens = decode(buildSemanticTokens(text, analysis).data);

    // Lowercase "valve" at line 1 is not an alias and not a device pin/register -> no token on it.
    expect(tokens.some((t) => t.line === 1 && t.start === 8)).toBe(false);
    // Temperature is logic property on line 2 (argCalc logic) but not on line 3 (move arg2 is anyNumber).
    expect(tokens.some((t) => t.line === 2 && t.start === 8 && t.type === 7)).toBe(true);
    expect(tokens.some((t) => t.line === 3 && t.start === 8 && t.type === 7)).toBe(false);
  });

  test("colors slot logic names at logicSlot position and declaration even with stale analysis", () => {
    const text = ["ls r0 d0 0 Charge", "alias Fresh d1"].join("\n");
    const analysis = { ...emptyAnalysis(), aliases: {} }; // stale: Fresh missing from analysis
    const tokens = decode(buildSemanticTokens(text, analysis).data);

    expect(tokens.some((t) => t.line === 0 && t.start === 11 && t.type === 7)).toBe(true);
    // Fresh is a register/device alias declaration from text alone: target d1 -> DEVICE_ALIAS (11).
    expect(tokens.some((t) => t.line === 1 && t.start === 6 && t.type === 11 && t.modifiers === 1)).toBe(true);
  });
});
