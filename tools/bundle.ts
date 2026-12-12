import { mkdirSync, rmSync } from "node:fs";
import { build } from "bun";

// Clean only extension/LSP output; webview and guide are built by separate commands
rmSync("./out/extension.js", { force: true });
rmSync("./out/extension.js.map", { force: true });
rmSync("./out/lsp", { recursive: true, force: true });
mkdirSync("./out", { recursive: true });

const commonOptions = {
  target: "node" as const,
  format: "cjs" as const,
  external: ["vscode", "node:*"],
  sourcemap: "external" as const,
  minify: false,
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

console.log("Bundle complete: out/extension.js, out/lsp/server.js");
