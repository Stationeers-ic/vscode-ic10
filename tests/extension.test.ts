import { describe, expect, test } from "bun:test";
import * as fs from "node:fs";
import * as path from "node:path";

const ROOT = path.join(__dirname, "..");

function assertFileExists(relativePath: string) {
  const fullPath = path.join(ROOT, relativePath);
  expect(fs.existsSync(fullPath)).toBe(true);
}

function assertJsonValid(relativePath: string) {
  const fullPath = path.join(ROOT, relativePath);
  const content = fs.readFileSync(fullPath, "utf-8");
  JSON.parse(content);
}

function loadJson(relativePath: string) {
  const fullPath = path.join(ROOT, relativePath);
  return JSON.parse(fs.readFileSync(fullPath, "utf-8"));
}

describe("Package.json", () => {
  test("exists and is valid JSON", () => {
    assertFileExists("package.json");
    assertJsonValid("package.json");
  });

  test("has correct name", () => {
    const pkg = loadJson("package.json");
    expect(pkg.name).toBe("stationeers-ic10");
  });

  test("has contributes.languages with ic10", () => {
    const pkg = loadJson("package.json");
    expect(pkg.contributes?.languages?.some((l: any) => l.id === "ic10")).toBe(true);
  });

  test("registers IcX, its compiler command and npm package", () => {
    const pkg = loadJson("package.json");
    expect(pkg.activationEvents).toContain("onLanguage:icx");
    expect(pkg.contributes?.languages?.some((language: any) => language.id === "icx" && language.extensions.includes(".icx"))).toBe(true);
    expect(pkg.contributes?.commands?.some((command: any) => command.command === "icx.compile")).toBe(true);
    expect(pkg.dependencies?.["@stationeers-ic/icx"]).toBe("^0.4.4");
    expect(pkg.contributes?.configuration?.properties?.["icx.compileOnSave"]?.default).toBe(true);
    expect(pkg.contributes?.configuration?.properties?.["icx.formatOnSave"]?.default).toBe(false);
    expect(pkg.contributes?.snippets).toContainEqual({ language: "icx", path: "./snippets/ic10.json" });
    expect(pkg.contributes?.snippets).toContainEqual({ language: "icx", path: "./snippets/icx.json" });
    const debuggerContribution = pkg.contributes?.debuggers?.find((entry: any) => entry.type === "ic10");
    expect(debuggerContribution?.languages).toEqual(["ic10", "icx"]);
    expect(pkg.contributes?.breakpoints).toContainEqual({ language: "icx" });
    expect(debuggerContribution?.configurationAttributes?.launch?.properties?.housing).toBeDefined();
    expect(fs.realpathSync(require.resolve("@stationeers-ic/icx"))).toBe(
      fs.realpathSync(path.join(ROOT, "node_modules", "@stationeers-ic", "icx", "index.js")),
    );
    expect(loadJson("node_modules/@stationeers-ic/icx/package.json").version).toMatch(/^\d+\.\d+\.\d+$/);
  });

  test("compile builds the guide before an extension-host launch", () => {
    const pkg = loadJson("package.json");
    expect(pkg.scripts.compile).toBe("bun tools/bundle.ts && bun run build:guide");
    expect(pkg.scripts["vscode:prepublish"]).toBe("bun run compile && npm run build:webview");
  });

  test("registers the IcX housing resource sidebar", () => {
    const pkg = loadJson("package.json");
    expect(pkg.activationEvents).toContain("onView:icx.resourceUsage");
    expect(pkg.contributes?.viewsContainers?.activitybar).toContainEqual({
      id: "icx",
      title: "%viewContainer.icx%",
      icon: "icons/icx-activity.svg",
    });
    expect(pkg.contributes?.views?.icx).toContainEqual({
      id: "icx.resourceUsage",
      name: "%view.icx.resourceUsage%",
      type: "webview",
    });
    assertFileExists("icons/icx-activity.svg");
  });

  test("activates lazily without onStartupFinished and exposes vscode-icons command when not on web", () => {
    const pkg = loadJson("package.json");
    expect(pkg.activationEvents).not.toContain("onStartupFinished");
    expect(pkg.activationEvents).toContain("onLanguage:ic10");
    expect(pkg.activationEvents).toContain("onLanguage:icx");
    expect(pkg.activationEvents).toContain("onCustomEditor:ic10EnvironmentEditor");
    expect(pkg.contributes?.commands).toContainEqual({
      command: "ic10.configureVscodeIcons",
      title: "%command.configureIcons%",
      icon: "$(file)",
    });
    expect(pkg.contributes?.menus?.commandPalette).toContainEqual({
      command: "ic10.configureVscodeIcons",
      when: "!isWeb",
    });
  });

  test("contributes Show Guide to editor context menu for IC10 and IcX files", () => {
    const pkg = loadJson("package.json");
    expect(pkg.contributes?.menus?.["editor/context"]).toContainEqual({
      command: "ic10.showGuide",
      when: "resourceExtname == .ic10 || resourceExtname == .ic || resourceExtname == .icx || resourceFilename =~ /\\.ic\\.json$/",
      group: "ic10",
    });
  });

  test("registers distinct file icons for IC10-related extensions", () => {
    const pkg = loadJson("package.json");
    expect(pkg.contributes?.iconThemes).toContainEqual({
      id: "ic10-file-icons",
      label: "IC10 File Icons",
      path: "./icons/ic10-icon-theme.json",
    });

    const theme = loadJson("icons/ic10-icon-theme.json");
    expect(theme.fileExtensions).toEqual({
      ic: "ic10-file-ic",
      ic10: "ic10-file-ic10",
      icx: "ic10-file-icx",
      "ic.json": "ic10-file-ic-json",
      "m.json": "ic10-file-m-json",
    });
    for (const iconName of Object.values(theme.fileExtensions)) {
      const iconPath = theme.iconDefinitions[iconName]?.iconPath;
      expect(iconPath).toBeString();
      assertFileExists(path.join("icons", iconPath));
    }
  });

  test("has contributes.grammars with ic10", () => {
    const pkg = loadJson("package.json");
    expect(pkg.contributes?.grammars?.some((g: any) => g.language === "ic10")).toBe(true);
  });

  test("maps custom semantic tokens to TextMate scopes", () => {
    const pkg = loadJson("package.json");
    const configurations = pkg.contributes?.semanticTokenScopes;
    const ic10 = configurations?.find((entry: any) => entry.language === "ic10")?.scopes;
    const icx = configurations?.find((entry: any) => entry.language === "icx")?.scopes;

    expect(ic10).toMatchObject({
      builtin: ["support.function.builtin.ic10"],
      instruction: ["entity.name.function.ic10"],
      register: ["variable.parameter.ic10"],
      device: ["variable.parameter.ic10"],
      constant: ["constant.other.ic10"],
      label: ["entity.name.tag.ic10"],
      property: ["support.type"],
      number: ["constant.numeric.ic10"],
      string: ["string.quoted.double.ic10"],
      variable: ["variable.other.ic10"],
    });
    expect(ic10.registerAlias).toEqual(["variable.other.ic10"]);
    expect(ic10.deviceAlias).toEqual(ic10.registerAlias);
    expect(icx.label).toEqual(["entity.name.tag.ic10"]);
    expect(icx.registerAlias).toEqual(["variable.other.ic10"]);
    expect(icx.deviceAlias).toEqual(icx.registerAlias);
  });

  test("maps shared IcX semantic tokens to the IC10 TextMate scopes", () => {
    const pkg = loadJson("package.json");
    const configurations = pkg.contributes?.semanticTokenScopes;
    const ic10 = configurations?.find((entry: any) => entry.language === "ic10")?.scopes;
    const icx = configurations?.find((entry: any) => entry.language === "icx")?.scopes;

    expect(icx).toMatchObject({
      builtin: ic10.builtin,
      function: ic10.instruction,
      register: ic10.register,
      device: ic10.device,
      registerAlias: ic10.registerAlias,
      deviceAlias: ic10.deviceAlias,
      constant: ic10.constant,
    });
  });

  test("has contributes.snippets with ic10", () => {
    const pkg = loadJson("package.json");
    expect(pkg.contributes?.snippets?.some((s: any) => s.language === "ic10")).toBe(true);
  });

  test("has contributes.debuggers with ic10", () => {
    const pkg = loadJson("package.json");
    expect(pkg.contributes?.debuggers?.some((d: any) => d.type === "ic10")).toBe(true);
  });

  test("binds F5 to environment debugging only for .ic.json files", () => {
    const pkg = loadJson("package.json");
    expect(pkg.contributes?.commands?.some((command: any) => command.command === "ic10.debugEnvironment")).toBe(true);
    expect(pkg.contributes?.keybindings).toContainEqual({
      command: "ic10.debugEnvironment",
      key: "f5",
      when: "(resourceFilename =~ /\\.ic\\.json$/ || activeCustomEditorId == ic10EnvironmentEditor) && !inDebugMode",
    });
  });
});

describe("Language files", () => {
  test("language/ic10.json exists and is valid", () => {
    assertFileExists("language/ic10.json");
    assertJsonValid("language/ic10.json");
  });

  test("syntaxes/ic10.tmLanguage.json exists and is valid", () => {
    assertFileExists("syntaxes/ic10.tmLanguage.json");
    assertJsonValid("syntaxes/ic10.tmLanguage.json");
  });

  test("syntaxes/icx.tmLanguage.json exists and is valid", () => {
    assertFileExists("syntaxes/icx.tmLanguage.json");
    assertJsonValid("syntaxes/icx.tmLanguage.json");
  });

  test("snippets/ic10.json exists and is valid", () => {
    assertFileExists("snippets/ic10.json");
    assertJsonValid("snippets/ic10.json");
  });

  test("IcX has only high-level snippets and reuses the IC10 snippet file", () => {
    assertJsonValid("snippets/icx.json");
    const pkg = loadJson("package.json");
    const shared = pkg.contributes.snippets.filter((entry: any) => entry.path === "./snippets/ic10.json");
    expect(shared.map((entry: any) => entry.language)).toEqual(["ic10", "icx"]);
    const snippets = loadJson("snippets/icx.json");
    expect(snippets["IcX: If"].body.join("\n")).toContain("${1:condition}");
    expect(Object.values(snippets).some((snippet: any) => snippet.body.join("\n").includes("for "))).toBe(true);
  });

  test("language/icx.json exists and is valid", () => {
    assertFileExists("language/icx.json");
    assertJsonValid("language/icx.json");
    const language = loadJson("language/icx.json");
    expect(language.indentationRules.increaseIndentPattern).toBeDefined();
    expect(language.indentationRules.decreaseIndentPattern).toBeDefined();
    expect(language.onEnterRules.length).toBeGreaterThan(0);
  });

  test("package localizations provide the same English and Russian keys", () => {
    const en = loadJson("package.nls.json");
    const ru = loadJson("package.nls.ru.json");
    expect(Object.keys(ru).sort()).toEqual(Object.keys(en).sort());
    expect(ru["command.compileIcx"]).toContain("Скомпилировать");
  });

  test("bunfig.toml configures Bun formatting and linting", () => {
    assertFileExists("bunfig.toml");
    const config = fs.readFileSync(path.join(ROOT, "bunfig.toml"), "utf-8");
    expect(config).toContain("[fmt]");
    expect(config).toContain("[lint.rules]");
  });
});

describe("Source files", () => {
  test("src/extension.ts exists", () => {
    assertFileExists("src/extension.ts");
  });

  test("src/lsp/server.ts exists", () => {
    assertFileExists("src/lsp/server.ts");
  });

  test("src/lsp/completion.ts exists", () => {
    assertFileExists("src/lsp/completion.ts");
  });

  test("src/lsp/ic10-analyzer.ts exists", () => {
    assertFileExists("src/lsp/ic10-analyzer.ts");
  });

  test("src/icx/client.ts exists", () => {
    assertFileExists("src/icx/client.ts");
  });

  test("src/debug/adapter.ts exists", () => {
    assertFileExists("src/debug/adapter.ts");
  });

  test("src/debug/provider.ts exists", () => {
    assertFileExists("src/debug/provider.ts");
  });

  test("src/debug/session.ts exists", () => {
    assertFileExists("src/debug/session.ts");
  });
});

describe("Compiled output", () => {
  test("out/extension.js exists", () => {
    assertFileExists("out/extension.js");
  });

  test("out/icx/server.mjs exists", () => {
    assertFileExists("out/icx/server.mjs");
  });

  test("out/lsp/server.js exists", () => {
    assertFileExists("out/lsp/server.js");
  });
});

describe("Snippets content", () => {
  test("has 'Main Loop' snippet", () => {
    const snippets = loadJson("snippets/ic10.json");
    expect("Main Loop" in snippets).toBe(true);
  });

  test("has 'device' snippet", () => {
    const snippets = loadJson("snippets/ic10.json");
    expect("device" in snippets || "Device Setup" in snippets).toBe(true);
  });
});
