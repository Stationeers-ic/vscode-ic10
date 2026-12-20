import { afterEach, describe, expect, mock, test } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

let activeFile: string | undefined;
let activeCustomFile: string | undefined;
let activeDocuments: any[] = [];
let vscodeLanguage = "en";
const errorMessages: string[] = [];
const debugLaunches: Array<{ folder: unknown; config: any }> = [];

class TabInputCustom {
  constructor(
    readonly uri: { fsPath: string },
    readonly viewType: string,
  ) {}
}

class EventEmitter {
  event = () => ({ dispose: () => {} });
  fire(): void {}
}

mock.module("vscode", () => ({
  TabInputCustom,
  EventEmitter,
  env: {
    get language() {
      return vscodeLanguage;
    },
  },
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
    get textDocuments() {
      return activeDocuments;
    },
    openTextDocument: mock(async (uri: { fsPath: string }) => {
      const existing = activeDocuments.find((document) => document.uri.fsPath === uri.fsPath);
      if (existing) return existing;
      const document = makeDocument(uri.fsPath, fs.readFileSync(uri.fsPath, "utf8"));
      activeDocuments.push(document);
      return document;
    }),
    fs: {
      writeFile: mock(async (uri: { fsPath: string }, content: Uint8Array) => {
        fs.writeFileSync(uri.fsPath, Buffer.from(content));
      }),
    },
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
  activeDocuments = [];
  vscodeLanguage = "en";
  errorMessages.length = 0;
  debugLaunches.length = 0;
  while (temporaryDirectories.length > 0) {
    fs.rmSync(temporaryDirectories.pop()!, { recursive: true, force: true });
  }
});

function makeDocument(filePath: string, text: string) {
  return {
    uri: { fsPath: filePath },
    getText: () => text,
    positionAt: (offset: number) => {
      const before = text.slice(0, offset);
      const lines = before.split(/\r\n|\n|\r/);
      return { line: lines.length - 1, character: lines.at(-1)?.length ?? 0 };
    },
  };
}

function makeIcxWorkspace(source: string) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "icx-debug-provider-"));
  temporaryDirectories.push(directory);
  const program = path.join(directory, "test.icx");
  const environment = path.join(directory, "test.ic.json");
  fs.writeFileSync(program, source);
  fs.writeFileSync(environment, JSON.stringify({
    version: 1,
    chips: [{ id: 1, file: "test.ic10" }],
    devices: [{ id: 1, PrefabName: "StructureCircuitHousingCompact", chip: 1 }],
    networks: [],
  }));
  activeFile = program;
  activeDocuments = [makeDocument(program, source)];
  return { directory, program, environment };
}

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
  test("provides a dynamic launch configuration when launch.json is absent", async () => {
    const { program, environment } = makeWorkspace(".ic10");
    const provider = new IC10DebugProvider();

    const configurations = await provider.provideDebugConfigurations(undefined);

    expect(configurations).toEqual([{
      type: "ic10",
      request: "launch",
      name: "Debug IC10",
      program: "${file}",
      stopOnEntry: true,
    }]);
    const config = await provider.resolveDebugConfiguration(undefined, { ...configurations![0], program });
    expect(config).toMatchObject({ program, environment, type: "ic10", request: "launch" });
  });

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

  test("logs a launch.json removal recommendation on every IC10 debug launch", async () => {
    const { program } = makeWorkspace(".ic10");
    const directory = path.dirname(program);
    fs.mkdirSync(path.join(directory, ".vscode"));
    fs.writeFileSync(
      path.join(directory, ".vscode", "launch.json"),
      JSON.stringify({ configurations: [{ type: "ic10", request: "launch", program: "${file}" }] }),
    );
    const warningLines: string[] = [];
    const provider = new IC10DebugProvider({ appendLine: (line: string) => warningLines.push(line) } as any);
    const folder = { uri: { fsPath: directory } } as any;

    await provider.resolveDebugConfiguration(folder, {});
    await provider.resolveDebugConfiguration(folder, {});

    expect(warningLines).toHaveLength(2);
    expect(warningLines[0]).toContain("Delete");
    expect(warningLines[0]).toContain(path.join(".vscode", "launch.json"));
    expect(warningLines[0]).toContain("works more reliably without it");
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
    expect(errorMessages).toEqual(["No IC10 or IcX file specified"]);
  });

  test("compiles the active IcX buffer and launches generated IC10 with its source map", async () => {
    const { directory, program, environment } = makeIcxWorkspace("var value = 1");
    activeDocuments = [makeDocument(program, "var value = 2")];
    const provider = new IC10DebugProvider();

    const config = await provider.resolveDebugConfiguration(undefined, {});

    expect(config).toMatchObject({
      program,
      ic10Program: path.join(directory, "test.ic10"),
      environment,
      icxSource: program,
      icxManifest: path.join(directory, "test.m.json"),
      icxHousing: "test",
    });
    expect(fs.readFileSync(config!.ic10Program, "utf8")).toContain("move r0 2");
    expect(JSON.parse(fs.readFileSync(config!.icxManifest, "utf8")).outputs[0].sourceMap.length).toBeGreaterThan(0);
    expect(JSON.parse(fs.readFileSync(config!.icxManifest, "utf8")).outputs[0].variables).toContainEqual(
      expect.objectContaining({ name: "value", location: { kind: "register", register: "r0" } }),
    );
    expect(errorMessages).toEqual([]);
  });

  test("does not launch IcX with compile errors and reports their source position", async () => {
    makeIcxWorkspace("var value = pow(2)");
    const provider = new IC10DebugProvider();

    const config = await provider.resolveDebugConfiguration(undefined, {});

    expect(config).toBeUndefined();
    expect(errorMessages[0]).toContain("test.icx:1:13 ICX226");
    expect(errorMessages[0]).toContain("pow expects 2 argument(s), got 1");
  });

  test("reports IcX compile errors in Russian", async () => {
    vscodeLanguage = "ru-RU";
    makeIcxWorkspace("var value = pow(2)");
    const provider = new IC10DebugProvider();

    expect(await provider.resolveDebugConfiguration(undefined, {})).toBeUndefined();
    expect(errorMessages[0]).toContain("pow ожидает аргументов: 2, получено: 1");
  });

  test("reports an unknown IcX housing with available names", async () => {
    makeIcxWorkspace("housing Main {\n yield\n}\nhousing Storage {\n yield\n}");
    const provider = new IC10DebugProvider();

    expect(await provider.resolveDebugConfiguration(undefined, { housing: "Missing" })).toBeUndefined();
    expect(errorMessages[0]).toBe('Unknown IcX housing "Missing". Available: Main, Storage');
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
