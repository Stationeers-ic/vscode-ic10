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
    const analysis = { aliases: {}, labels: {}, defines: {}, errors: [] };
    const tokens = decode(buildSemanticTokens(text, analysis).data);
    const at = (start: number) => tokens.find((token) => token.line === 0 && token.start === start);

    expect(at(4)).toMatchObject({ length: 4, type: 12 });
    expect(at(9)).toMatchObject({ length: 9, type: 9 });
    expect(at(20)).toMatchObject({ length: 3, type: 12 });
    expect(at(24)).toMatchObject({ length: 7, type: 9 });
  });
});
