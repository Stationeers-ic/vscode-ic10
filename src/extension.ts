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
import { autoOpenGuard } from "./editor/auto-open";
import { IC10CustomEditorProvider } from "./editor/ic10-editor";
import { maybeShowGuide, showGuide } from "./guide";
import { setExtensionLocale } from "./i18n";
import { activateVscodeIconsIntegration } from "./icons/vscode-icons";
import { activateIcx, deactivateIcx } from "./icx/client";

// Language client instance
let client: LanguageClient;

// Status bar item
let statusBarItem: vscode.StatusBarItem;

// Output channel for approximate errors
let warningsChannel: vscode.OutputChannel;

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
  setExtensionLocale(vscode.env.language);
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
  activateIcx(context);
  activateVscodeIconsIntegration(context);

  // Create output channel for approximate errors (no exact position)
  warningsChannel = vscode.window.createOutputChannel("IC10 Warnings");
  client.onNotification(
    "ic10/approximateErrors",
    (params: { uri: string; errors: Array<{ line: number; message: string; severity: string; code: string }> }) => {
      const fileName = params.uri.split("/").pop() || params.uri;
      for (const error of params.errors) {
        const prefix = error.severity === "error" ? "Error" : error.severity === "warning" ? "Warning" : "Info";
        warningsChannel.appendLine(`[${prefix}] ${fileName}:${error.line + 1} — ${error.message}`);
      }
      warningsChannel.appendLine("");
    },
  );

  // Activate debug provider
  activateDebug(context, warningsChannel);

  // Register IC10 Custom Editor for .ic.json files
  context.subscriptions.push(IC10CustomEditorProvider.register(context));

  // Register save environment command
  context.subscriptions.push(
    vscode.commands.registerCommand("ic10.saveEnvironment", async () => {
      IC10CustomEditorProvider.sendSaveCommand();
    }),
  );

  // Register switch to built-in JSON editor
  context.subscriptions.push(
    vscode.commands.registerCommand("ic10.openWithBuiltInEditor", async () => {
      const uri = IC10CustomEditorProvider.getCurrentUri();
      if (!uri) return;
      autoOpenGuard.suppress(uri.toString());
      // Close current custom editor tab, then open with default editor
      await vscode.commands.executeCommand("workbench.action.closeActiveEditor");
      await vscode.commands.executeCommand("vscode.openWith", uri, "default");
    }),
  );

  // Register switch to visual editor
  context.subscriptions.push(
    vscode.commands.registerCommand("ic10.openWithVisualEditor", async () => {
      let uri = IC10CustomEditorProvider.getCurrentUri();
      if (!uri) {
        const activeEditor = vscode.window.activeTextEditor;
        if (activeEditor?.document.fileName.endsWith(".ic.json")) {
          uri = activeEditor.document.uri;
        }
      }
      if (!uri) return;
      autoOpenGuard.clear(uri.toString());
      await vscode.commands.executeCommand("workbench.action.closeActiveEditor");
      await vscode.commands.executeCommand("vscode.openWith", uri, IC10CustomEditorProvider.viewType);
    }),
  );

  // Register open editor command (legacy compatibility)
  context.subscriptions.push(
    vscode.commands.registerCommand("ic10.openEditor", async () => {
      let uri = IC10CustomEditorProvider.getCurrentUri();
      if (!uri) {
        const activeEditor = vscode.window.activeTextEditor;
        if (activeEditor?.document.fileName.endsWith(".ic.json")) {
          uri = activeEditor.document.uri;
        }
      }
      if (!uri) {
        vscode.window.showWarningMessage("No active IC10 editor");
        return;
      }
      await vscode.commands.executeCommand("vscode.openWith", uri, IC10CustomEditorProvider.viewType);
    }),
  );

  // Auto-open when switching to .ic.json tab
  context.subscriptions.push(
    vscode.window.onDidChangeActiveTextEditor(async (editor) => {
      if (editor?.document.fileName.endsWith(".ic.json")) {
        const uri = editor.document.uri.toString();
        if (autoOpenGuard.consume(uri) || autoOpenGuard.wasVisual(uri)) return;
        const config = vscode.workspace.getConfiguration("ic10");
        if (config.get<boolean>("editor.autoOpen", false)) {
          await vscode.commands.executeCommand(
            "vscode.openWith",
            editor.document.uri,
            IC10CustomEditorProvider.viewType,
          );
        }
      }
    }),
  );

  // Create status bar item
  statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
  statusBarItem.text = "$(code) IC10";
  statusBarItem.tooltip = "IC10 Language";
  context.subscriptions.push(statusBarItem);

  // Update status bar when active editor changes or diagnostics change
  const updateStatusBar = () => {
    const editor = vscode.window.activeTextEditor;
    const isIcx = editor?.document.languageId === "icx";
    if (
      editor &&
      (isIcx ||
        editor.document.languageId === "ic10" ||
        editor.document.fileName.endsWith(".ic10") ||
        editor.document.fileName.endsWith(".ic"))
    ) {
      const diagnostics = vscode.languages.getDiagnostics(editor.document.uri);
      const errorCount = diagnostics.filter((d) => d.severity === vscode.DiagnosticSeverity.Error).length;
      const warningCount = diagnostics.filter((d) => d.severity === vscode.DiagnosticSeverity.Warning).length;
      let statusText = isIcx ? "$(code) IcX" : "$(code) IC10";
      if (errorCount > 0 || warningCount > 0) {
        statusText += ` | $(error) ${errorCount} $(warning) ${warningCount}`;
      }
      statusBarItem.text = statusText;
      statusBarItem.show();
    } else {
      statusBarItem.hide();
    }
  };

  context.subscriptions.push(vscode.window.onDidChangeActiveTextEditor(updateStatusBar));
  context.subscriptions.push(vscode.languages.onDidChangeDiagnostics(updateStatusBar));
  updateStatusBar();

  // Register validation command
  context.subscriptions.push(
    vscode.commands.registerCommand("ic10.validate", () => {
      const editor = vscode.window.activeTextEditor;
      if (editor && editor.document.languageId === "ic10") {
        vscode.window.showInformationMessage("Validating IC10 file...");
      }
    }),
  );

  // Register validate all command
  context.subscriptions.push(
    vscode.commands.registerCommand("ic10.validateAll", async () => {
      const files = await vscode.workspace.findFiles("**/*.{ic10,ic}");
      if (files.length === 0) {
        vscode.window.showInformationMessage("No IC10 files found in workspace");
        return;
      }
      let totalErrors = 0;
      for (const file of files) {
        const diagnostics = vscode.languages.getDiagnostics(file);
        totalErrors += diagnostics.filter((d) => d.severity === vscode.DiagnosticSeverity.Error).length;
      }
      vscode.window.showInformationMessage(`Validated ${files.length} IC10 file(s). ${totalErrors} error(s) found.`);
    }),
  );

  // Register toggle linting command
  context.subscriptions.push(
    vscode.commands.registerCommand("ic10.toggleLinting", async () => {
      const config = vscode.workspace.getConfiguration("ic10");
      const current = config.get<boolean>("linting.enabled", true);
      await config.update("linting.enabled", !current, vscode.ConfigurationTarget.Global);
      vscode.window.showInformationMessage(`IC10 linting ${!current ? "enabled" : "disabled"}`);
    }),
  );

  // Register show guide command
  context.subscriptions.push(vscode.commands.registerCommand("ic10.showGuide", () => showGuide(context)));

  // Show guide after installation and extension updates
  maybeShowGuide(context);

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

      // Open the new file in the visual editor
      const uri = vscode.Uri.file(icJsonPath);
      autoOpenGuard.markVisual(uri.toString());
      await vscode.commands.executeCommand("vscode.openWith", uri, IC10CustomEditorProvider.viewType);

      vscode.window.showInformationMessage(`Created ${path.basename(icJsonPath)}`);
    }),
  );
}

// Extension deactivation
export async function deactivate(): Promise<void> {
  await Promise.all([client?.stop(), deactivateIcx()]);
}
