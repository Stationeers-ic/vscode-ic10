import { afterEach, describe, expect, mock, test } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

let activeFile: string | undefined;
let activeCustomFile: string | undefined;
const errorMessages: string[] = [];
const debugLaunches: Array<{ folder: unknown; config: any }> = [];

class TabInputCustom {
  constructor(
    readonly uri: { fsPath: string },
    readonly viewType: string,
  ) {}
}

mock.module("vscode", () => ({
  TabInputCustom,
  window: {
    get activeTextEditor() {
      return activeFile ? { document: { uri: { fsPath: activeFile } } } : undefined;
    },
    get tabGroups() {
      return {
        activeTabGroup: {
          activeTab: activeCustomFile
            ? { input: new TabInputCustom({ fsPath: activeCustomFile }, "ic10EnvironmentEditor") }
            : undefined,
        },
      };
    },
    showErrorMessage: mock(async (message: string) => {
      errorMessages.push(message);
      return undefined;
    }),
  },
  Uri: {
    file: (fsPath: string) => ({ fsPath }),
  },
  workspace: {
    getConfiguration: () => ({ get: (_key: string, defaultValue: unknown) => defaultValue }),
    getWorkspaceFolder: (uri: unknown) => ({ uri }),
  },
  debug: {
    startDebugging: mock(async (folder: unknown, config: any) => {
      debugLaunches.push({ folder, config });
      return true;
    }),
  },
}));

const { IC10DebugProvider, startActiveEnvironment } = await import("../../src/debug/provider");
const temporaryDirectories: string[] = [];

afterEach(() => {
  activeFile = undefined;
  activeCustomFile = undefined;
  errorMessages.length = 0;
  debugLaunches.length = 0;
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

function makeEnvironment(visual = false, firstChipFile?: string) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "ic10-environment-launch-"));
  temporaryDirectories.push(directory);
  const environment = path.join(directory, "test.ic.json");
  fs.writeFileSync(
    environment,
    JSON.stringify({
      version: 1,
      chips: [{ id: 4, ...(firstChipFile === undefined ? {} : { file: firstChipFile }) }, { id: 8, file: "second.ic10" }],
      devices: [],
      networks: [],
    }),
  );
  fs.writeFileSync(path.join(directory, "first.ic10"), "yield\n");
  fs.writeFileSync(path.join(directory, "second.ic10"), "yield\n");
  if (visual) {
    activeCustomFile = environment;
  } else {
    activeFile = environment;
  }
  return { environment, program: path.join(directory, "first.ic10") };
}

describe("IC10DebugProvider", () => {
  for (const extension of [".ic10", ".ic"] as const) {
    test(`uses the active ${extension} file without launch.json`, async () => {
      const { program, environment } = makeWorkspace(extension);
      const provider = new IC10DebugProvider();

      const config = await provider.resolveDebugConfiguration(undefined, {});

      expect(config).toMatchObject({
        type: "ic10",
        request: "launch",
        name: "Debug IC10",
        program,
        environment,
        stopOnEntry: true,
      });
      expect(errorMessages).toHaveLength(0);
    });
  }

  for (const visual of [false, true]) {
    test(`launches the first chip from an active ${visual ? "visual" : "text"} environment editor`, async () => {
      const { environment, program } = makeEnvironment(visual, "first.ic10");
      const provider = new IC10DebugProvider();

      const config = await provider.resolveDebugConfiguration(undefined, {});

      expect(config).toMatchObject({ program, environment, type: "ic10", request: "launch" });
      expect(errorMessages).toHaveLength(0);
    });
  }

  test("handles launch.json when ${file} resolves to the environment itself", async () => {
    const { environment, program } = makeEnvironment(false, "first.ic10");
    const provider = new IC10DebugProvider();

    const config = await provider.resolveDebugConfiguration(undefined, { program: environment });

    expect(config).toMatchObject({ program, environment });
    expect(errorMessages).toHaveLength(0);
  });

  test("reports an environment without a file on its first chip", async () => {
    makeEnvironment(false, undefined);
    const provider = new IC10DebugProvider();

    const config = await provider.resolveDebugConfiguration(undefined, {});

    expect(config).toBeUndefined();
    expect(errorMessages).toEqual(["No chip file specified in test.ic.json"]);
  });

  test("keeps the diagnostic when the active file is not IC10", async () => {
    activeFile = path.join(os.tmpdir(), "launch.json");
    const provider = new IC10DebugProvider();

    const config = await provider.resolveDebugConfiguration(undefined, {});

    expect(config).toBeUndefined();
    expect(errorMessages).toEqual(["No IC10 file specified"]);
  });
});


describe("startActiveEnvironment", () => {
  test("starts a concrete IC10 configuration from the active visual environment", async () => {
    const { environment, program } = makeEnvironment(true, "first.ic10");
    activeFile = path.join(path.dirname(environment), "unrelated.ic10");

    expect(await startActiveEnvironment()).toBe(true);

    expect(debugLaunches).toHaveLength(1);
    expect(debugLaunches[0].config).toMatchObject({
      type: "ic10",
      request: "launch",
      program,
      environment,
      stopOnEntry: true,
    });
    expect(errorMessages).toHaveLength(0);
  });

  test("reports when no environment editor is active", async () => {
    activeFile = path.join(os.tmpdir(), "main.ic10");

    expect(await startActiveEnvironment()).toBe(false);
    expect(debugLaunches).toHaveLength(0);
    expect(errorMessages).toEqual(["No active IC10 environment file"]);
  });
});
