import * as path from "node:path";
import * as vscode from "vscode";
import {
  LanguageClient,
  type LanguageClientOptions,
  type ServerOptions,
  TransportKind,
} from "vscode-languageclient/node";
import { activateDebug } from "./debug/provider";

let client: LanguageClient;

export function activate(context: vscode.ExtensionContext) {
  const serverModule = context.asAbsolutePath(path.join("out", "lsp", "server.js"));

  const serverOptions: ServerOptions = {
    run: { module: serverModule, transport: TransportKind.ipc },
    debug: {
      module: serverModule,
      transport: TransportKind.ipc,
      options: { execArgv: ["--nolazy", "--inspect=6009"] },
    },
  };

  const clientOptions: LanguageClientOptions = {
    documentSelector: [{ scheme: "file", language: "ic10" }],
  };

  client = new LanguageClient("ic10LanguageServer", "IC10 Language Server", serverOptions, clientOptions);

  client.start();

  activateDebug(context);

  // Validate command
  context.subscriptions.push(
    vscode.commands.registerCommand("ic10.validate", () => {
      const editor = vscode.window.activeTextEditor;
      if (editor && editor.document.languageId === "ic10") {
        vscode.window.showInformationMessage("Validating IC10 file...");
      }
    }),
  );
}

export function deactivate(): Thenable<void> | undefined {
  if (!client) return undefined;
  return client.stop();
}
