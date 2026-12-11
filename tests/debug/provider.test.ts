import { afterEach, describe, expect, mock, test } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

let activeFile: string | undefined;
const errorMessages: string[] = [];

mock.module("vscode", () => ({
  window: {
    get activeTextEditor() {
      return activeFile ? { document: { uri: { fsPath: activeFile } } } : undefined;
    },
    showErrorMessage: mock(async (message: string) => {
      errorMessages.push(message);
      return undefined;
    }),
  },
}));

const { IC10DebugProvider } = await import("../../src/debug/provider");
const temporaryDirectories: string[] = [];

afterEach(() => {
  activeFile = undefined;
  errorMessages.length = 0;
  while (temporaryDirectories.length > 0) {
    fs.rmSync(temporaryDirectories.pop()!, { recursive: true, force: true });
  }
});

function makeWorkspace(extension: ".ic" | ".ic10") {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "ic10-debug-provider-"));
  temporaryDirectories.push(directory);
  const program = path.join(directory, `test${extension}`);
  const environment = path.join(directory, "test.ic.json");
  fs.writeFileSync(program, "yield\n");
  fs.writeFileSync(environment, "{}\n");
  activeFile = program;
  return { program, environment };
}

describe("IC10DebugProvider", () => {
  for (const extension of [".ic10", ".ic"] as const) {
    test(`uses the active ${extension} file without launch.json`, async () => {
      const { program, environment } = makeWorkspace(extension);
      const provider = new IC10DebugProvider();

      const config = await provider.resolveDebugConfiguration(undefined, {});

      expect(config?.program).toBe(program);
      expect(config?.environment).toBe(environment);
      expect(errorMessages).toHaveLength(0);
    });
  }

  test("keeps the diagnostic when the active file is not IC10", async () => {
    activeFile = path.join(os.tmpdir(), "launch.json");
    const provider = new IC10DebugProvider();

    const config = await provider.resolveDebugConfiguration(undefined, {});

    expect(config).toBeUndefined();
    expect(errorMessages).toEqual(["No IC10 file specified"]);
  });
});
