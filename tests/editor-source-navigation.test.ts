import { afterEach, describe, expect, test } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { resolveSourcePath } from "../src/editor/source-navigation";

const temporaryDirectories: string[] = [];

function createEnvironmentDirectory(): string {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "ic10-source-navigation-"));
  temporaryDirectories.push(directory);
  return directory;
}

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

describe("Environment source navigation", () => {
  test("opens a sibling IcX source for IC10 and IC chip programs", () => {
    const directory = createEnvironmentDirectory();
    const environmentPath = path.join(directory, "Main.ic.json");
    fs.writeFileSync(path.join(directory, "Main.icx"), "housing Main loop {}");
    fs.writeFileSync(path.join(directory, "Other.icx"), "housing Other loop {}");

    expect(resolveSourcePath(environmentPath, "Main.ic10", "chip")).toBe(path.join(directory, "Main.icx"));
    expect(resolveSourcePath(environmentPath, "Other.ic", "chip")).toBe(path.join(directory, "Other.icx"));
  });

  test("falls back to the referenced chip program when no IcX source exists", () => {
    const directory = createEnvironmentDirectory();
    const environmentPath = path.join(directory, "Main.ic.json");

    expect(resolveSourcePath(environmentPath, "scripts/Main.ic10", "chip")).toBe(
      path.join(directory, "scripts", "Main.ic10"),
    );
  });

  test("resolves plugin paths without applying chip source mapping", () => {
    const directory = createEnvironmentDirectory();
    const environmentPath = path.join(directory, "Main.ic.json");
    const absolutePlugin = path.join(directory, "shared", "behavior.cjs");
    fs.mkdirSync(path.join(directory, "plugins"));
    fs.writeFileSync(path.join(directory, "plugins", "behavior.icx"), "plugin source");

    expect(resolveSourcePath(environmentPath, "plugins/behavior.cjs", "plugin")).toBe(
      path.join(directory, "plugins", "behavior.cjs"),
    );
    expect(resolveSourcePath(environmentPath, absolutePlugin, "plugin")).toBe(absolutePlugin);
  });
});
