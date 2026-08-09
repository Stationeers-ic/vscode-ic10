// Simple validation script - no VS Code required
const fs = require("fs");
const path = require("path");

const checks = [];
let passed = 0;
let failed = 0;

function check(name, fn) {
  try {
    fn();
    console.log(`✓ ${name}`);
    passed++;
  } catch (e) {
    console.log(`✗ ${name}: ${e.message}`);
    failed++;
  }
}

function assert(condition, msg) {
  if (!condition) throw new Error(msg || "Assertion failed");
}

function assertFileExists(file) {
  assert(fs.existsSync(path.join(__dirname, file)), `File not found: ${file}`);
}

function assertJsonValid(file) {
  const content = fs.readFileSync(path.join(__dirname, file), "utf-8");
  JSON.parse(content);
}

// Package.json checks
check("package.json exists", () => assertFileExists("package.json"));
check("package.json is valid JSON", () => assertJsonValid("package.json"));

check("package.json has correct name", () => {
  const pkg = JSON.parse(fs.readFileSync("package.json", "utf-8"));
  assert(pkg.name === "vscode-ic10", `Expected name "vscode-ic10", got "${pkg.name}"`);
});

check("package.json has contributes.languages", () => {
  const pkg = JSON.parse(fs.readFileSync("package.json", "utf-8"));
  assert(pkg.contributes?.languages?.some((l) => l.id === "ic10"), "Missing ic10 language");
});

check("package.json has contributes.grammars", () => {
  const pkg = JSON.parse(fs.readFileSync("package.json", "utf-8"));
  assert(pkg.contributes?.grammars?.some((g) => g.language === "ic10"), "Missing ic10 grammar");
});

check("package.json has contributes.snippets", () => {
  const pkg = JSON.parse(fs.readFileSync("package.json", "utf-8"));
  assert(pkg.contributes?.snippets?.some((s) => s.language === "ic10"), "Missing ic10 snippets");
});

check("package.json has contributes.debuggers", () => {
  const pkg = JSON.parse(fs.readFileSync("package.json", "utf-8"));
  assert(pkg.contributes?.debuggers?.some((d) => d.type === "ic10"), "Missing ic10 debugger");
});

// Language files
check("language/ic10.json exists", () => assertFileExists("language/ic10.json"));
check("language/ic10.json is valid JSON", () => assertJsonValid("language/ic10.json"));

check("syntaxes/ic10.tmLanguage.json exists", () => assertFileExists("syntaxes/ic10.tmLanguage.json"));
check("syntaxes/ic10.tmLanguage.json is valid JSON", () => assertJsonValid("syntaxes/ic10.tmLanguage.json"));

check("snippets/ic10.json exists", () => assertFileExists("snippets/ic10.json"));
check("snippets/ic10.json is valid JSON", () => assertJsonValid("snippets/ic10.json"));

// Biome config
check("biome.json exists", () => assertFileExists("biome.json"));
check("biome.json is valid JSON", () => assertJsonValid("biome.json"));

// Source files
check("src/extension.ts exists", () => assertFileExists("src/extension.ts"));
check("src/lsp/server.ts exists", () => assertFileExists("src/lsp/server.ts"));
check("src/lsp/completion.ts exists", () => assertFileExists("src/lsp/completion.ts"));
check("src/lsp/diagnostics.ts exists", () => assertFileExists("src/lsp/diagnostics.ts"));
check("src/debug/adapter.ts exists", () => assertFileExists("src/debug/adapter.ts"));
check("src/debug/provider.ts exists", () => assertFileExists("src/debug/provider.ts"));
check("src/debug/session.ts exists", () => assertFileExists("src/debug/session.ts"));

// Compiled output
check("out/extension.js exists (compiled)", () => assertFileExists("out/extension.js"));
check("out/lsp/server.js exists (compiled)", () => assertFileExists("out/lsp/server.js"));
check("out/debug/adapter.js exists (compiled)", () => assertFileExists("out/debug/adapter.js"));

// Snippets content
check("snippets/ic10.json has 'Main Loop' snippet", () => {
  const snippets = JSON.parse(fs.readFileSync("snippets/ic10.json", "utf-8"));
  assert("Main Loop" in snippets, "Missing 'Main Loop' snippet");
});

check("snippets/ic10.json has 'device' snippet", () => {
  const snippets = JSON.parse(fs.readFileSync("snippets/ic10.json", "utf-8"));
  assert("device" in snippets || "Device Setup" in snippets, "Missing 'device' snippet");
});

// Summary
console.log(`\n${passed} passed, ${failed} failed\n`);
process.exit(failed > 0 ? 1 : 0);
