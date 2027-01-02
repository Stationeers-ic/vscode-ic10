import * as fs from "node:fs";
import * as path from "node:path";

import { Builer } from "@stationeers-ic/ic10";
import * as vscode from "vscode";

import { getWorkspaceChipFiles, getWorkspacePluginFiles, relativeWorkspaceFilePath } from "../debug/workspace-files";
import { autoOpenGuard } from "./auto-open";
import { haveSameChipFiles, restoreChipFilePaths } from "./environment";
import { extractPinAliases, type PinAliases } from "./pin-aliases";
import {
  createCustomRepository,
  DEFAULT_PLUGIN_DOWNLOAD_DIRECTORY,
  DEFAULT_PLUGIN_REPOSITORY,
  installCatalogPlugin,
  loadPluginCatalog,
  parsePluginCatalog,
  type PluginCatalogEntry,
  type PluginRepository,
  PluginStoreError,
  resolvePluginDownloadDirectory,
} from "./plugin-store";
import { resolveSourcePath, type SourceKind } from "./source-navigation";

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

    const matchesChipSource = (uri: vscode.Uri): boolean => {
      if (uri.scheme !== "file") return false;
      const envDir = path.dirname(document.uri.fsPath);
      return this.getChipFileEntries(document).some(
        (chip) => path.resolve(envDir, chip.file) === path.resolve(uri.fsPath),
      );
    };

    const sendUpdatedPinAliases = () => {
      this.sendChipPinAliases(document, webviewPanel);
    };

    const pinAliasSubscriptions: vscode.Disposable[] = [
      vscode.workspace.onDidChangeTextDocument((e) => {
        if (matchesChipSource(e.document.uri)) sendUpdatedPinAliases();
      }),
      vscode.workspace.onDidOpenTextDocument((doc) => {
        if (matchesChipSource(doc.uri)) sendUpdatedPinAliases();
      }),
      vscode.workspace.onDidSaveTextDocument((doc) => {
        if (matchesChipSource(doc.uri)) sendUpdatedPinAliases();
      }),
    ];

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
          case "getPluginStore":
            await this.sendPluginStore(document, webviewPanel);
            break;
          case "openPluginSettings":
            await vscode.commands.executeCommand("workbench.action.openSettings", "ic10.plugins");
            break;
          case "openSource":
            await this.openSource(document, message.source, message.kind);
            break;
          case "installPlugin":
            await this.installPlugin(document, webviewPanel, message);
            break;
          case "addPluginRepository":
            await this.addPluginRepository(document, webviewPanel, message);
            break;
          case "removePluginRepository":
            await this.removePluginRepository(document, webviewPanel, message);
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
      for (const subscription of pinAliasSubscriptions) subscription.dispose();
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

      const chipPinAliases = this.computeChipPinAliases(document);
      webviewPanel.webview.postMessage({ type: "loadEnvironment", environment, chipPinAliases });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error("Failed to load environment:", error);
      vscode.window.showErrorMessage(`Failed to load IC10 environment: ${message}`);
      webviewPanel.webview.postMessage({ type: "loadError", error: message });
    }
  }

  private getChipFileEntries(document: vscode.TextDocument): Array<{ id: number; file: string }> {
    try {
      const raw = JSON.parse(document.getText());
      if (!Array.isArray(raw?.chips)) return [];
      return raw.chips.filter(
        (chip: unknown): chip is { id: number; file: string } =>
          Boolean(chip) &&
          typeof (chip as { id?: unknown }).id === "number" &&
          typeof (chip as { file?: unknown }).file === "string" &&
          Boolean((chip as { file: string }).file),
      );
    } catch {
      return [];
    }
  }

  private computeChipPinAliases(document: vscode.TextDocument): Record<number, PinAliases> {
    const result: Record<number, PinAliases> = {};
    const envDir = path.dirname(document.uri.fsPath);
    for (const chip of this.getChipFileEntries(document)) {
      try {
        const resolvedPath = path.resolve(envDir, chip.file);
        const openDoc = vscode.workspace.textDocuments.find((doc) => path.resolve(doc.uri.fsPath) === resolvedPath);
        const code = openDoc
          ? openDoc.getText()
          : fs.existsSync(resolvedPath)
            ? fs.readFileSync(resolvedPath, "utf-8")
            : "";
        result[chip.id] = extractPinAliases(code);
      } catch {
        result[chip.id] = {};
      }
    }
    return result;
  }

  private sendChipPinAliases(document: vscode.TextDocument, webviewPanel: vscode.WebviewPanel): void {
    webviewPanel.webview.postMessage({
      type: "chipPinAliases",
      aliases: this.computeChipPinAliases(document),
    });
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

  private async openSource(document: vscode.TextDocument, source: unknown, kind: unknown): Promise<void> {
    try {
      if (typeof source !== "string" || !source.trim() || (kind !== "chip" && kind !== "plugin")) {
        throw new Error("Invalid source file request");
      }
      const filePath = resolveSourcePath(document.uri.fsPath, source, kind as SourceKind);
      if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
        throw new Error(`Source file not found: ${filePath}`);
      }
      const sourceDocument = await vscode.workspace.openTextDocument(vscode.Uri.file(filePath));
      await vscode.window.showTextDocument(sourceDocument, { preview: false });
    } catch (error) {
      vscode.window.showErrorMessage(error instanceof Error ? error.message : String(error));
    }
  }

  private pluginDownloadDirectory(document: vscode.TextDocument): string {
    const configured = vscode.workspace
      .getConfiguration("ic10", document.uri)
      .get<string>("plugins.downloadDirectory", DEFAULT_PLUGIN_DOWNLOAD_DIRECTORY);
    return resolvePluginDownloadDirectory(configured, path.dirname(document.uri.fsPath));
  }

  private async sendPluginFiles(document: vscode.TextDocument, webviewPanel: vscode.WebviewPanel): Promise<void> {
    try {
      const workspaceFiles = await getWorkspacePluginFiles(document.uri.fsPath);
      const files = workspaceFiles.map((file) => relativeWorkspaceFilePath(document.uri.fsPath, file));
      const knownFiles = new Set(workspaceFiles.map((file) => path.normalize(file)));
      const downloadDirectory = this.pluginDownloadDirectory(document);
      if (fs.existsSync(downloadDirectory)) {
        for (const entry of fs.readdirSync(downloadDirectory, { withFileTypes: true })) {
          if (!entry.isFile() || !entry.name.endsWith(".cjs")) continue;
          const file = path.join(downloadDirectory, entry.name);
          if (!knownFiles.has(path.normalize(file))) files.push(file);
        }
      }
      webviewPanel.webview.postMessage({ type: "pluginFiles", files });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error("Failed to list device plugin files:", error);
      vscode.window.showErrorMessage(`Failed to list device plugin files: ${message}`);
    }
  }

  private configuredPluginRepositories(document: vscode.TextDocument): {
    repositories: PluginRepository[];
    errors: Array<{ repositoryId: string; message: string }>;
  } {
    const repositories = [DEFAULT_PLUGIN_REPOSITORY];
    const errors: Array<{ repositoryId: string; message: string }> = [];
    const configured = vscode.workspace.getConfiguration("ic10", document.uri).get<unknown>("plugins.repositories", []);
    if (!Array.isArray(configured)) {
      return {
        repositories,
        errors: [{ repositoryId: "configuration", message: "Plugin repositories must be an array" }],
      };
    }
    for (const candidate of configured) {
      try {
        if (!candidate || typeof candidate !== "object") throw new Error("Repository must be an object");
        const entry = candidate as Record<string, unknown>;
        if (typeof entry.name !== "string" || typeof entry.url !== "string") {
          throw new Error("Repository name and URL must be strings");
        }
        repositories.push(createCustomRepository(entry.name, entry.url));
      } catch (error) {
        errors.push({
          repositoryId: "configuration",
          message: error instanceof Error ? error.message : String(error),
        });
      }
    }
    return { repositories, errors };
  }

  private async sendPluginStore(document: vscode.TextDocument, webviewPanel: vscode.WebviewPanel): Promise<void> {
    const { repositories, errors } = this.configuredPluginRepositories(document);
    const results = await Promise.all(
      repositories.map(async (repository) => {
        try {
          return { catalog: await loadPluginCatalog(repository), repositoryId: repository.id };
        } catch (error) {
          return {
            repositoryId: repository.id,
            error: error instanceof Error ? error.message : String(error),
          };
        }
      }),
    );
    const catalogs = results.flatMap((result) => ("catalog" in result && result.catalog ? [result.catalog] : []));
    for (const result of results) {
      if ("error" in result && result.error) errors.push({ repositoryId: result.repositoryId, message: result.error });
    }
    webviewPanel.webview.postMessage({ type: "pluginStore", repositories, catalogs, errors });
  }

  private sendPluginStoreOperationError(webviewPanel: vscode.WebviewPanel, message: any, error: unknown): void {
    webviewPanel.webview.postMessage({
      type: "pluginStoreResponse",
      requestId: message.requestId,
      ok: false,
      message: error instanceof Error ? error.message : String(error),
      requiresOverwrite: error instanceof PluginStoreError && error.requiresOverwrite,
    });
  }

  private async installPlugin(
    document: vscode.TextDocument,
    webviewPanel: vscode.WebviewPanel,
    message: any,
  ): Promise<void> {
    try {
      const candidate = message.repository as PluginRepository | undefined;
      if (!candidate || typeof candidate.name !== "string" || typeof candidate.url !== "string") {
        throw new Error("Invalid plugin repository");
      }
      const repository =
        candidate.id === DEFAULT_PLUGIN_REPOSITORY.id && candidate.url === DEFAULT_PLUGIN_REPOSITORY.url
          ? DEFAULT_PLUGIN_REPOSITORY
          : createCustomRepository(candidate.name, candidate.url);
      const catalog = parsePluginCatalog(
        {
          schemaVersion: 1,
          name: repository.name,
          repository: repository.url,
          plugins: [message.plugin as PluginCatalogEntry],
        },
        repository,
      );
      const plugin = catalog.plugins[0]!;
      const file = await installCatalogPlugin(
        repository,
        plugin,
        this.pluginDownloadDirectory(document),
        message.overwrite === true,
      );
      webviewPanel.webview.postMessage({
        type: "pluginStoreResponse",
        requestId: message.requestId,
        ok: true,
        action: "installed",
        pluginId: plugin.id,
        version: plugin.version,
        file,
        attachDeviceId: typeof message.attachDeviceId === "number" ? message.attachDeviceId : undefined,
      });
      await this.sendPluginFiles(document, webviewPanel);
    } catch (error) {
      this.sendPluginStoreOperationError(webviewPanel, message, error);
    }
  }

  private async addPluginRepository(
    document: vscode.TextDocument,
    webviewPanel: vscode.WebviewPanel,
    message: any,
  ): Promise<void> {
    try {
      const repository = createCustomRepository(String(message.name ?? ""), String(message.url ?? ""));
      const { repositories } = this.configuredPluginRepositories(document);
      if (repositories.some((candidate) => candidate.url === repository.url)) {
        throw new Error("This plugin repository is already configured");
      }
      const custom = repositories
        .filter((candidate) => candidate.custom)
        .map((candidate) => ({ name: candidate.name, url: candidate.url }));
      custom.push({ name: repository.name, url: repository.url });
      await vscode.workspace
        .getConfiguration("ic10", document.uri)
        .update("plugins.repositories", custom, vscode.ConfigurationTarget.Global);
      webviewPanel.webview.postMessage({
        type: "pluginStoreResponse",
        requestId: message.requestId,
        ok: true,
        action: "repositoryChanged",
      });
      await this.sendPluginStore(document, webviewPanel);
    } catch (error) {
      this.sendPluginStoreOperationError(webviewPanel, message, error);
    }
  }

  private async removePluginRepository(
    document: vscode.TextDocument,
    webviewPanel: vscode.WebviewPanel,
    message: any,
  ): Promise<void> {
    try {
      const url = createCustomRepository("Repository", String(message.url ?? "")).url;
      const { repositories } = this.configuredPluginRepositories(document);
      const custom = repositories
        .filter((candidate) => candidate.custom && candidate.url !== url)
        .map((candidate) => ({ name: candidate.name, url: candidate.url }));
      await vscode.workspace
        .getConfiguration("ic10", document.uri)
        .update("plugins.repositories", custom, vscode.ConfigurationTarget.Global);
      webviewPanel.webview.postMessage({
        type: "pluginStoreResponse",
        requestId: message.requestId,
        ok: true,
        action: "repositoryChanged",
      });
      await this.sendPluginStore(document, webviewPanel);
    } catch (error) {
      this.sendPluginStoreOperationError(webviewPanel, message, error);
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
