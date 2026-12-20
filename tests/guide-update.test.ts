import { describe, expect, mock, test } from "bun:test";

mock.module("vscode", () => ({}));

const { maybeShowGuide } = await import("../src/guide");

describe("Guide updates", () => {
  test("schedules the guide after installation and a version update, but not on every activation", () => {
    const versions = new Map<string, unknown>();
    const version = { value: "3.1.11" };
    const callbacks: Array<() => void> = [];
    const context = {
      extension: {
        get packageJSON() {
          return { version: version.value };
        },
      },
      globalState: {
        get: (key: string) => versions.get(key),
        update: mock(async (key: string, value: unknown) => versions.set(key, value)),
      },
    } as any;
    const schedule = (callback: () => void) => callbacks.push(callback);

    maybeShowGuide(context, schedule);
    expect(callbacks).toHaveLength(1);
    expect(versions.get("ic10.guideVersion")).toBe("3.1.11");

    maybeShowGuide(context, schedule);
    expect(callbacks).toHaveLength(1);

    version.value = "3.1.12";
    maybeShowGuide(context, schedule);
    expect(callbacks).toHaveLength(2);
    expect(versions.get("ic10.guideVersion")).toBe("3.1.12");
  });
});
