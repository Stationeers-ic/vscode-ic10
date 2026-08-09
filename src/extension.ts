// VS Code IC10 Extension - main entry point
// Provides syntax highlighting, linting, debugging, and snippets for IC10 language
import * as fs from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";
import {
  LanguageClient,
  type LanguageClientOptions,
  type ServerOptions,
  TransportKind,
} from "vscode-languageclient/node";
import { activateDebug } from "./debug/provider";

// Language client instance
let client: LanguageClient;

// Default environment template
function generateEnvironmentTemplate(icFilePath: string): object {
  const icFileName = path.basename(icFilePath, path.extname(icFilePath));
  return {
    version: 1,
    chips: [
      {
        id: 1,
        file: `${icFileName}${path.extname(icFilePath)}`,
      },
    ],
    devices: [
      {
        id: 1,
        PrefabName: "StructureCircuitHousingCompact",
        chip: 1,
        ports: [
          {
            port: "default",
            network: "base",
          },
        ],
      },
    ],
    networks: [
      {
        id: "base",
        type: "data",
      },
    ],
  };
}

// Extension activation entry point
export function activate(context: vscode.ExtensionContext) {
  // Path to compiled language server
  const serverModule = context.asAbsolutePath(path.join("out", "lsp", "server.js"));

  // Configure language server options
  const serverOptions: ServerOptions = {
    run: { module: serverModule, transport: TransportKind.ipc },
    debug: {
      module: serverModule,
      transport: TransportKind.ipc,
      options: { execArgv: ["--nolazy", "--inspect=6009"] },
    },
  };

  // Configure client options - only activate for IC10 files
  const clientOptions: LanguageClientOptions = {
    documentSelector: [{ scheme: "file", language: "ic10" }],
  };

  // Create and start language client
  client = new LanguageClient("ic10LanguageServer", "IC10 Language Server", serverOptions, clientOptions);
  client.start();

  // Activate debug provider
  activateDebug(context);

  // Register validation command
  context.subscriptions.push(
    vscode.commands.registerCommand("ic10.validate", () => {
      const editor = vscode.window.activeTextEditor;
      if (editor && editor.document.languageId === "ic10") {
        vscode.window.showInformationMessage("Validating IC10 file...");
      }
    }),
  );

  // Register generate environment command
  context.subscriptions.push(
    vscode.commands.registerCommand("ic10.generateEnvironment", async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) {
        vscode.window.showWarningMessage("No active editor");
        return;
      }

      const document = editor.document;
      const filePath = document.uri.fsPath;
      const ext = path.extname(filePath).toLowerCase();

      // Only work with .ic10 or .ic files
      if (ext !== ".ic10" && ext !== ".ic") {
        vscode.window.showWarningMessage("This command only works with .ic10 or .ic files");
        return;
      }

      // Generate .ic.json path
      const icJsonPath = filePath.replace(/\.(ic10|ic)$/, ".ic.json");

      // Check if file already exists
      if (fs.existsSync(icJsonPath)) {
        const overwrite = await vscode.window.showWarningMessage(
          `${path.basename(icJsonPath)} already exists. Overwrite?`,
          "Yes",
          "No",
        );
        if (overwrite !== "Yes") {
          return;
        }
      }

      // Generate and write environment file
      const env = generateEnvironmentTemplate(filePath);
      fs.writeFileSync(icJsonPath, `${JSON.stringify(env, null, 2)}\n`);

      // Open the new file
      const doc = await vscode.workspace.openTextDocument(icJsonPath);
      await vscode.window.showTextDocument(doc);

      vscode.window.showInformationMessage(`Created ${path.basename(icJsonPath)}`);
    }),
  );
}

// Extension deactivation
export function deactivate(): Thenable<void> | undefined {
  if (!client) return undefined;
  return client.stop();
}
