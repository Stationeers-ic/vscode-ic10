import * as vscode from "vscode";
import { activateLSP } from "./lsp/server";
import { activateDebug } from "./debug/provider";

export function activate(context: vscode.ExtensionContext) {
  activateLSP(context);
  activateDebug(context);

  // Validate command
  context.subscriptions.push(
    vscode.commands.registerCommand("ic10.validate", () => {
      const editor = vscode.window.activeTextEditor;
      if (editor && editor.document.languageId === "ic10") {
        vscode.window.showInformationMessage("Validating IC10 file...");
      }
    })
  );
}

export function deactivate() {}
