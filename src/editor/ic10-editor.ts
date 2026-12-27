import * as fs from "node:fs";
import * as path from "node:path";

import { Builer } from "@stationeers-ic/ic10";
import * as vscode from "vscode";

import { getWorkspaceChipFiles, getWorkspacePluginFiles, relativeWorkspaceFilePath } from "../debug/workspace-files";
import { autoOpenGuard } from "./auto-open";
import { haveSameChipFiles, restoreChipFilePaths } from "./environment";

/**
 * Custom Text Editor for .ic.json files
 * Uses VS Code's TextDocument as document model
 * VS Code handles save automatically via TextDocument
 */
export class IC10CustomEditorProvider implements vscode.CustomTextEditorProvider {
  public static readonly viewType = "ic10EnvironmentEditor";

  private static extensionUri: vscode.Uri;
  private static currentPanel: vscode.WebviewPanel | undefined;
  private static currentUri: vscode.Uri | undefined;
  private static savingDocuments = new Set<string>();
  private static ownWrites = new Map<string, string>();
  private static webviewWatcher: fs.FSWatcher | undefined;

  public static register(context: vscode.ExtensionContext): vscode.Disposable {
    IC10CustomEditorProvider.extensionUri = context.extensionUri;
    const provider = new IC10CustomEditorProvider();
    const disposable = vscode.window.registerCustomEditorProvider(IC10CustomEditorProvider.viewType, provider, {
      webviewOptions: {
        retainContextWhenHidden: true,
      },
    });

    // Watch for webview rebuilds in dev mode
    if (process.env.VITE_WATCH === "true") {
      const webviewDir = path.resolve(context.extensionUri.fsPath, "out", "webview");
      if (fs.existsSync(webviewDir)) {
        IC10CustomEditorProvider.webviewWatcher = fs.watch(webviewDir, { recursive: true }, () => {
          if (IC10CustomEditorProvider.currentPanel) {
            IC10CustomEditorProvider.currentPanel.webview.postMessage({ type: "reload" });
          }
        });
      }
    }

    return vscode.Disposable.from(disposable, {
      dispose() {
        IC10CustomEditorProvider.webviewWatcher?.close();
      },
    });
  }

  public static sendSaveCommand(): void {
    if (IC10CustomEditorProvider.currentPanel) {
      IC10CustomEditorProvider.currentPanel.webview.postMessage({ type: "requestSave" });
    }
  }

  public static getCurrentUri(): vscode.Uri | undefined {
    return IC10CustomEditorProvider.currentUri;
  }

  /**
   * Called when user opens a .ic.json file
   * Creates the webview and sets up message handling
   */
  public async resolveCustomTextEditor(
    document: vscode.TextDocument,
    webviewPanel: vscode.WebviewPanel,
    _token: vscode.CancellationToken,
  ): Promise<void> {
    // Set webview options
    webviewPanel.webview.options = {
      enableScripts: true,
      localResourceRoots: [vscode.Uri.joinPath(IC10CustomEditorProvider.extensionUri, "out", "webview")],
    };

    // Set webview HTML
    webviewPanel.webview.html = this.getHtml(webviewPanel.webview);

    // Track current panel and URI
    IC10CustomEditorProvider.currentPanel = webviewPanel;
    IC10CustomEditorProvider.currentUri = document.uri;
    autoOpenGuard.markVisual(document.uri.toString());

    // Set context for keybindings
    vscode.commands.executeCommand("setContext", "ic10EnvironmentEditorVisible", true);

    // Handle visibility changes
    webviewPanel.onDidChangeViewState((e) => {
      vscode.commands.executeCommand("setContext", "ic10EnvironmentEditorVisible", e.webviewPanel.visible);
    });

    // Listen for document changes from outside and sync to webview
    const documentKey = document.uri.toString();
    const documentChangeListener = vscode.workspace.onDidChangeTextDocument((e) => {
      if (e.document.uri.toString() !== documentKey) return;
      const ownContent = IC10CustomEditorProvider.ownWrites.get(documentKey);
      if (ownContent !== undefined && e.document.getText() === ownContent) {
        IC10CustomEditorProvider.ownWrites.delete(documentKey);
        return;
      }
      if (!IC10CustomEditorProvider.savingDocuments.has(documentKey)) {
        this.sendEnvironment(document, webviewPanel);
      }
    });

    // Handle messages from webview
    webviewPanel.webview.onDidReceiveMessage(
      async (message) => {
        switch (message.type) {
          case "getEnvironment":
            await this.sendEnvironment(document, webviewPanel);
            break;
          case "getChipFiles":
            await this.sendChipFiles(document, webviewPanel);
            break;
          case "getPluginFiles":
            await this.sendPluginFiles(document, webviewPanel);
            break;
          case "save":
            await this.saveEnvironment(document, message.json, webviewPanel);
            break;
        }
      },
      null,
      [],
    );

    // Send initial environment and workspace source files to the webview
    await this.sendEnvironment(document, webviewPanel);
    await this.sendChipFiles(document, webviewPanel);
    await this.sendPluginFiles(document, webviewPanel);

    // Clean up when panel is disposed
    webviewPanel.onDidDispose(() => {
      IC10CustomEditorProvider.currentPanel = undefined;
      IC10CustomEditorProvider.currentUri = undefined;
      documentChangeListener.dispose();
      vscode.commands.executeCommand("setContext", "ic10EnvironmentEditorVisible", false);
    });
  }

  /**
   * Parse .ic.json file and send to webview
   * Transforms file→code for chips, then code→file for webview display
   */
  private async sendEnvironment(document: vscode.TextDocument, webviewPanel: vscode.WebviewPanel): Promise<void> {
    try {
      const rawEnv = JSON.parse(document.getText());
      const originalChips = JSON.parse(document.getText()).chips || [];

      // Extract meta before Builder (Builder doesn't know about meta)
      const meta = rawEnv.meta;
      delete rawEnv.meta;

      // file → code для чипов (Builder EnvSchema не принимает "file")
      for (const chip of rawEnv.chips || []) {
        if (chip.file && typeof chip.file === "string") {
          const filePath = path.resolve(path.dirname(document.uri.fsPath), chip.file);
          chip.code = fs.existsSync(filePath) ? fs.readFileSync(filePath, "utf-8") : "";
          delete chip.file;
        }
      }

      // Builder сам обрабатывает "default" порты через ParserV1
      const builder = Builer.from(JSON.stringify(rawEnv));
      const environment = builder.toData();

      // code → file для чипов (webview видит file, не code)
      for (let i = 0; i < (environment.chips || []).length; i++) {
        const chip = environment.chips[i];
        if (chip.code !== undefined) {
          (chip as Record<string, unknown>).file = originalChips[i]?.file || `chip${chip.id}.ic10`;
          delete (chip as Record<string, unknown>).code;
        }
      }

      // Restore meta for webview
      if (meta !== undefined) {
        (environment as Record<string, unknown>).meta = meta;
      }

      webviewPanel.webview.postMessage({ type: "loadEnvironment", environment });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error("Failed to load environment:", error);
      vscode.window.showErrorMessage(`Failed to load IC10 environment: ${message}`);
      webviewPanel.webview.postMessage({ type: "loadError", error: message });
    }
  }

  private async sendChipFiles(document: vscode.TextDocument, webviewPanel: vscode.WebviewPanel): Promise<void> {
    try {
      const files = await getWorkspaceChipFiles(document.uri.fsPath);
      webviewPanel.webview.postMessage({
        type: "chipFiles",
        files: files.map((file) => relativeWorkspaceFilePath(document.uri.fsPath, file)),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      vscode.window.showErrorMessage(`Failed to list IC10 workspace files: ${message}`);
    }
  }

  private async sendPluginFiles(document: vscode.TextDocument, webviewPanel: vscode.WebviewPanel): Promise<void> {
    try {
      const files = await getWorkspacePluginFiles(document.uri.fsPath);
      webviewPanel.webview.postMessage({
        type: "pluginFiles",
        files: files.map((file) => relativeWorkspaceFilePath(document.uri.fsPath, file)),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error("Failed to list device plugin files:", error);
      vscode.window.showErrorMessage(`Failed to list device plugin files: ${message}`);
    }
  }

  /**
   * Save environment from webview to document
   * Receives builder.toJson() from webview (with code fields in chips)
   * Maps chips back to original file paths and writes to disk
   */
  private async saveEnvironment(
    document: vscode.TextDocument,
    json: string,
    webviewPanel: vscode.WebviewPanel,
  ): Promise<void> {
    const documentKey = document.uri.toString();
    if (IC10CustomEditorProvider.savingDocuments.has(documentKey)) return;
    IC10CustomEditorProvider.savingDocuments.add(documentKey);
    const startingVersion = document.version;
    let saveError: string | undefined;
    try {
      const webviewEnv = JSON.parse(json);

      // Читаем файл на диске для получения оригинальных file путей
      const fileContent = document.getText();
      const fileRawEnv = JSON.parse(fileContent);

      // Extract meta from both sources before Builder
      const webviewMeta = webviewEnv.meta;
      delete webviewEnv.meta;
      const fileMeta = fileRawEnv.meta;
      delete fileRawEnv.meta;

      // Каноникализация webview через Builder (file → code для валидации)
      const webviewEnvForBuilder = {
        ...webviewEnv,
        chips: (webviewEnv.chips || []).map((chip: Record<string, unknown>) => {
          const c = { ...chip };
          if (c.file && typeof c.file === "string") {
            const filePath = path.resolve(path.dirname(document.uri.fsPath), c.file as string);
            c.code = fs.existsSync(filePath) ? fs.readFileSync(filePath, "utf-8") : "";
            delete c.file;
          }
          return c;
        }),
      };
      const webviewBuilder = Builer.from(JSON.stringify(webviewEnvForBuilder));
      const webviewCanonical = webviewBuilder.toJson();

      // Каноникализация файла на диске (file → code для каждого чипа)
      const fileEnvForBuilder = {
        ...fileRawEnv,
        chips: (fileRawEnv.chips || []).map((chip: Record<string, unknown>) => {
          const c = { ...chip };
          if (c.file && typeof c.file === "string") {
            const filePath = path.resolve(path.dirname(document.uri.fsPath), c.file as string);
            c.code = fs.existsSync(filePath) ? fs.readFileSync(filePath, "utf-8") : "";
            delete c.file;
          }
          return c;
        }),
      };
      const fileBuilder = Builer.from(JSON.stringify(fileEnvForBuilder));
      const fileCanonical = fileBuilder.toJson();

      // Если идентичны — проверяем meta и пути к исходникам чипов
      if (webviewCanonical === fileCanonical && webviewMeta === fileMeta && haveSameChipFiles(webviewEnv, fileRawEnv)) {
        return;
      }

      restoreChipFilePaths(webviewEnv, fileRawEnv);

      // Restore meta for disk
      if (webviewMeta !== undefined) {
        webviewEnv.meta = webviewMeta;
      }

      const newContent = JSON.stringify(webviewEnv, null, 2);
      if (document.version !== startingVersion) {
        throw new Error("The environment changed while it was being saved. Retry the save.");
      }

      IC10CustomEditorProvider.ownWrites.set(documentKey, newContent);
      const edit = new vscode.WorkspaceEdit();
      const fullRange = new vscode.Range(document.positionAt(0), document.positionAt(document.getText().length));
      edit.replace(document.uri, fullRange, newContent);
      const applied = await vscode.workspace.applyEdit(edit);
      if (!applied) throw new Error("VS Code could not apply the environment edit");
    } catch (error) {
      saveError = error instanceof Error ? error.message : String(error);
      console.error("Failed to save environment:", error);
      vscode.window.showErrorMessage(`Failed to save IC10 environment: ${saveError}`);
    } finally {
      if (saveError) IC10CustomEditorProvider.ownWrites.delete(documentKey);
      IC10CustomEditorProvider.savingDocuments.delete(documentKey);
      webviewPanel.webview.postMessage({
        type: "saveResult",
        success: !saveError,
        error: saveError,
      });
    }
  }

  /**
   * Generate webview HTML
   */
  private getHtml(webview: vscode.Webview): string {
    const scriptUri = webview.asWebviewUri(
      vscode.Uri.joinPath(IC10CustomEditorProvider.extensionUri, "out", "webview", "webview.js"),
    );
    const styleUri = webview.asWebviewUri(
      vscode.Uri.joinPath(IC10CustomEditorProvider.extensionUri, "out", "webview", "assets", "index.css"),
    );

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>IC10 Environment Editor</title>
  <link rel="stylesheet" href="${styleUri}">
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    html, body, #root {
      width: 100%;
      height: 100%;
      overflow: hidden;
      font-family: var(--vscode-font-family);
      font-size: var(--vscode-font-size);
      color: var(--vscode-foreground);
      background-color: var(--vscode-editor-background);
    }
  </style>
</head>
<body>
  <div id="root"></div>
  <script src="${scriptUri}"></script>
</body>
</html>`;
  }
}
