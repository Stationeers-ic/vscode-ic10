import { describe, expect, test } from "bun:test";
import { haveSameChipFiles, restoreChipFilePaths } from "../src/editor/environment";

describe("Environment chip file persistence", () => {
  test("detects a path-only change to the second chip", () => {
    const current = {
      chips: [
        { id: 1, file: "main.ic10", code: "yield" },
        { id: 2, file: "chip2.ic10", code: "yield" },
      ],
    };
    const edited = {
      chips: [
        { id: 1, file: "main.ic10", code: "yield" },
        { id: 2, file: "other.ic10", code: "yield" },
      ],
    };

    expect(haveSameChipFiles(current, edited)).toBe(false);
    expect(haveSameChipFiles(current, { chips: [...current.chips].reverse() })).toBe(true);
  });

  test("keeps edited paths by chip id when restoring file fields", () => {
    const current = {
      chips: [
        { id: 1, file: "main.ic10" },
        { id: 2, file: "chip2.ic10" },
      ],
    };
    const edited = {
      chips: [
        { id: 2, file: "renamed.ic10", code: "yield" },
        { id: 1, code: "yield" },
        { id: 3, code: "yield" },
      ],
    };

    restoreChipFilePaths(edited, current);

    expect(edited.chips).toEqual([
      { id: 2, file: "renamed.ic10" },
      { id: 1, file: "main.ic10" },
      { id: 3, file: "chip3.ic10" },
    ]);
  });
});
