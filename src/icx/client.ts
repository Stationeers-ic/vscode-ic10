import * as path from "node:path";

import { type Diagnostic as IcxCompilerDiagnostic, formatIcx } from "@stationeers-ic/icx";
import * as vscode from "vscode";
import {
  LanguageClient,
  type LanguageClientOptions,
  type ServerOptions,
  TransportKind,
} from "vscode-languageclient/node";

import { t } from "../i18n";
import { compileIcxDocument } from "./compiler";
import { ICX_RESOURCE_VIEW_ID, IcxResourceUsageView } from "./resource-view";

let client: LanguageClient | undefined;
let outputChannel: vscode.OutputChannel | undefined;

export function activateIcx(context: vscode.ExtensionContext): void {
  const serverModule = context.asAbsolutePath(path.join("out", "icx", "server.mjs"));
  const serverOptions: ServerOptions = {
    run: { module: serverModule, transport: TransportKind.ipc },
    debug: { module: serverModule, transport: TransportKind.ipc },
  };
  const clientOptions: LanguageClientOptions = {
    documentSelector: [{ scheme: "file", language: "icx" }],
    initializationOptions: { locale: vscode.env.language },
    synchronize: {
      fileEvents: [
        vscode.workspace.createFileSystemWatcher("**/*.icx"),
        vscode.workspace.createFileSystemWatcher("**/*.ic.json"),
      ],
    },
  };

  outputChannel = vscode.window.createOutputChannel("IcX");
  const resourceUsageView = new IcxResourceUsageView(context);
  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider(ICX_RESOURCE_VIEW_ID, resourceUsageView, {
      webviewOptions: { retainContextWhenHidden: true },
    }),
  );
  client = new LanguageClient("icxLanguageServer", "IcX Language Server", serverOptions, clientOptions);
  context.subscriptions.push(outputChannel);
  void client.start().catch(reportIcxError);
  context.subscriptions.push(
    vscode.commands.registerCommand("icx.compile", async () => {
      try {
        await compileActiveDocument();
      } catch (cause) {
        reportIcxError(cause);
      }
    }),
    vscode.workspace.onWillSaveTextDocument((event) => {
      const document = event.document;
      const enabled = vscode.workspace.getConfiguration("icx", document.uri).get<boolean>("formatOnSave", false);
      if (!enabled || document.languageId !== "icx" || document.uri.scheme !== "file") return;
      const editorConfig = vscode.workspace.getConfiguration("editor", document.uri);
      const formatted = formatIcx(document.getText(), {
        tabSize: editorConfig.get<number>("tabSize", 2),
        insertSpaces: editorConfig.get<boolean>("insertSpaces", true),
      });
      if (formatted === document.getText()) return;
      const lastLine = document.lineAt(document.lineCount - 1);
      const fullRange = new vscode.Range(0, 0, lastLine.lineNumber, lastLine.text.length);
      event.waitUntil(Promise.resolve([vscode.TextEdit.replace(fullRange, formatted)]));
    }),
    vscode.workspace.onDidSaveTextDocument(async (document) => {
      const enabled = vscode.workspace.getConfiguration("icx", document.uri).get<boolean>("compileOnSave", true);
      if (!enabled || document.languageId !== "icx" || document.uri.scheme !== "file") return;
      try {
        await compileDocument(document, false);
      } catch (cause) {
        reportIcxError(cause);
      }
    }),
  );
}

export async function deactivateIcx(): Promise<void> {
  await client?.stop();
  client = undefined;
}

async function compileActiveDocument(): Promise<void> {
  const editor = vscode.window.activeTextEditor;
  if (editor?.document.languageId !== "icx" || editor.document.uri.scheme !== "file") {
    void vscode.window.showWarningMessage(t("openIcx"));
    return;
  }
  await compileDocument(editor.document, true);
}

async function compileDocument(document: vscode.TextDocument, interactive: boolean): Promise<void> {
  const result = await compileIcxDocument(document, vscode.env.language);
  logDiagnostics(document, result.diagnostics);
  if (result.diagnostics.some((diagnostic) => diagnostic.severity === "error")) {
    if (interactive) {
      outputChannel?.show(true);
      void vscode.window.showErrorMessage(t("compileFailed"));
    }
    return;
  }

  if (interactive) {
    const first = result.outputs[0];
    if (first) await vscode.window.showTextDocument(vscode.Uri.file(first.path), { preview: true });
    void vscode.window.showInformationMessage(
      t("generated", { count: result.outputs.length, directory: path.dirname(document.uri.fsPath) }),
    );
  }
}

function logDiagnostics(document: vscode.TextDocument, diagnostics: IcxCompilerDiagnostic[]): void {
  outputChannel?.clear();
  for (const diagnostic of diagnostics) {
    const position = document.positionAt(diagnostic.span.start);
    outputChannel?.appendLine(
      `${document.fileName}:${position.line + 1}:${position.character + 1} — ${diagnostic.message}`,
    );
  }
}

function reportIcxError(cause: unknown): void {
  const message = cause instanceof Error ? (cause.stack ?? cause.message) : String(cause);
  outputChannel?.appendLine(message);
  outputChannel?.show(true);
  void vscode.window.showErrorMessage(`IcX: ${cause instanceof Error ? cause.message : String(cause)}`);
}
