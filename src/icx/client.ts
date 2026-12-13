import * as path from "node:path";
import { compile, formatIcx, type Diagnostic as IcxCompilerDiagnostic, loadIcxEnvironmentForFile } from "icx/src/index";
import * as vscode from "vscode";
import {
  LanguageClient,
  type LanguageClientOptions,
  type ServerOptions,
  TransportKind,
} from "vscode-languageclient/node";
import { getIcxManifestPath, getIcxOutputPath } from "./output";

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
    synchronize: {
      fileEvents: [
        vscode.workspace.createFileSystemWatcher("**/*.icx"),
        vscode.workspace.createFileSystemWatcher("**/*.ic.json"),
      ],
    },
  };

  outputChannel = vscode.window.createOutputChannel("IcX");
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
    void vscode.window.showWarningMessage("Open an .icx file to compile");
    return;
  }
  await compileDocument(editor.document, true);
}

async function compileDocument(document: vscode.TextDocument, interactive: boolean): Promise<void> {
  const environment = loadIcxEnvironmentForFile(document.uri.fsPath);
  const sourceName = path.basename(document.uri.fsPath, path.extname(document.uri.fsPath));
  const result = await compile(document.getText(), { environment, sourceName });
  logDiagnostics(document, result.diagnostics);
  if (result.diagnostics.some((diagnostic) => diagnostic.severity === "error")) {
    if (interactive) {
      outputChannel?.show(true);
      void vscode.window.showErrorMessage("IcX compilation failed. See the IcX output for details.");
    }
    return;
  }

  const outputDirectory = path.dirname(document.uri.fsPath);
  const encoder = new TextEncoder();
  for (const output of result.outputs) {
    const target = vscode.Uri.file(getIcxOutputPath(document.uri.fsPath, output.fileName));
    await vscode.workspace.fs.writeFile(target, encoder.encode(`${output.code}\n`));
  }
  const manifest = {
    source: path.basename(document.uri.fsPath),
    outputs: result.outputs.map((output) => ({
      name: output.name,
      file: output.fileName,
      sourceMap: output.sourceMap,
    })),
  };
  await vscode.workspace.fs.writeFile(
    vscode.Uri.file(getIcxManifestPath(document.uri.fsPath)),
    encoder.encode(`${JSON.stringify(manifest, null, 2)}\n`),
  );

  if (interactive) {
    const first = result.outputs[0];
    if (first) {
      const target = vscode.Uri.file(getIcxOutputPath(document.uri.fsPath, first.fileName));
      await vscode.window.showTextDocument(target, { preview: true });
    }
    void vscode.window.showInformationMessage(
      `IcX: generated ${result.outputs.length} IC10 file(s) in ${outputDirectory}`,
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
