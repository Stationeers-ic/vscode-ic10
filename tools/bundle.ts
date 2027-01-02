import { mkdirSync, renameSync, rmSync } from "node:fs";
import { resolve } from "node:path";

import { build } from "bun";

// Clean only extension/LSP output; webview and guide are built by separate commands
rmSync("./out/extension.js", { force: true });
rmSync("./out/extension.js.map", { force: true });
rmSync("./out/lsp", { recursive: true, force: true });
rmSync("./out/icx", { recursive: true, force: true });
mkdirSync("./out", { recursive: true });

const commonOptions = {
  target: "node" as const,
  format: "cjs" as const,
  external: ["vscode", "node:*"],
  sourcemap: "external" as const,
  minify: { whitespace: true, syntax: true, identifiers: false },
};

console.log("Bundling extension...");

const extResult = await build({
  ...commonOptions,
  entrypoints: ["./src/extension.ts"],
  outdir: "./out",
});
if (!extResult.success) {
  console.error("Extension bundle failed:");
  for (const log of extResult.logs) console.error(log);
  process.exit(1);
}

console.log("Bundling LSP server...");

const lspResult = await build({
  ...commonOptions,
  entrypoints: ["./src/lsp/server.ts"],
  outdir: "./out/lsp",
});
if (!lspResult.success) {
  console.error("LSP server bundle failed:");
  for (const log of lspResult.logs) console.error(log);
  process.exit(1);
}

console.log("Bundling IcX language server...");

const icxResult = await build({
  ...commonOptions,
  format: "esm",
  entrypoints: [resolve("node_modules/@stationeers-ic/icx/lsp/server.js")],
  outdir: "./out/icx",
});
if (!icxResult.success) {
  console.error("IcX LSP server bundle failed:");
  for (const log of icxResult.logs) console.error(log);
  process.exit(1);
}
renameSync("./out/icx/server.js", "./out/icx/server.mjs");

console.log("Bundle complete: out/extension.js, out/lsp/server.js, out/icx/server.mjs");
