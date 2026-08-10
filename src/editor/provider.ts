import * as vscode from "vscode";
import * as path from "path";
import * as fs from "fs";

export class IC10EditorProvider implements vscode.WebviewPanelSerializer {
  public static readonly viewType = "ic10EnvironmentEditor";

  private static extensionUri: vscode.Uri;

  constructor(extensionUri: vscode.Uri) {
    IC10EditorProvider.extensionUri = extensionUri;
  }

  public static register(context: vscode.ExtensionContext): vscode.Disposable {
    IC10EditorProvider.extensionUri = context.extensionUri;
    const provider = new IC10EditorProvider(context.extensionUri);
    const disposable = vscode.window.registerWebviewPanelSerializer(IC10EditorProvider.viewType, provider);
    return disposable;
  }

  public async deserializeWebviewPanel(webviewPanel: vscode.WebviewPanel, state: unknown): Promise<void> {
    const document = vscode.window.activeTextEditor?.document;
    if (document && document.fileName.endsWith(".ic.json")) {
      await IC10EditorPanel.createOrShow(IC10EditorProvider.extensionUri, webviewPanel, document.uri);
    }
  }

  public static async openForFile(uri: vscode.Uri): Promise<void> {
    const column = vscode.ViewColumn.One;

    if (IC10EditorPanel.currentPanel) {
      IC10EditorPanel.currentPanel.panel.reveal(column);
      await IC10EditorPanel.currentPanel.loadFile(uri);
      return;
    }

    const panel = vscode.window.createWebviewPanel(
      IC10EditorProvider.viewType,
      "IC10 Environment Editor",
      column,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [vscode.Uri.joinPath(vscode.Uri.file(path.resolve(__dirname, "../..")), "out", "webview")],
      },
    );

    await IC10EditorPanel.createOrShow(IC10EditorProvider.extensionUri, panel, uri);
  }
}

class IC10EditorPanel {
  public static currentPanel: IC10EditorPanel | undefined;

  public readonly panel: vscode.WebviewPanel;
  private readonly extensionUri: vscode.Uri;
  private disposables: vscode.Disposable[] = [];
  private currentFile: vscode.Uri | undefined;

  public static async createOrShow(
    extensionUri: vscode.Uri,
    existingPanel: vscode.WebviewPanel,
    fileUri: vscode.Uri,
  ): Promise<void> {
    if (IC10EditorPanel.currentPanel) {
      IC10EditorPanel.currentPanel.panel.webview.html = IC10EditorPanel.getHtml(existingPanel.webview, extensionUri);
      await IC10EditorPanel.currentPanel.loadFile(fileUri);
      return;
    }

    const panel = existingPanel;
    panel.webview.html = IC10EditorPanel.getHtml(panel.webview, extensionUri);

    IC10EditorPanel.currentPanel = new IC10EditorPanel(panel, extensionUri);
    await IC10EditorPanel.currentPanel.loadFile(fileUri);
  }

  private constructor(panel: vscode.WebviewPanel, extensionUri: vscode.Uri) {
    this.panel = panel;
    this.extensionUri = extensionUri;

    this.panel.onDidDispose(() => this.dispose(), null, this.disposables);
    this.panel.webview.onDidReceiveMessage(
      async (message) => {
        switch (message.type) {
          case "getEnvironment":
            await this.sendEnvironment();
            break;
          case "save":
            await this.saveEnvironment(message.environment);
            break;
          case "getDeviceCatalog":
            await this.sendDeviceCatalog();
            break;
        }
      },
      null,
      this.disposables,
    );
  }

  public async loadFile(uri: vscode.Uri): Promise<void> {
    this.currentFile = uri;
    this.panel.title = path.basename(uri.fsPath);
    await this.sendEnvironment();
  }

  private async sendEnvironment(): Promise<void> {
    if (!this.currentFile) return;

    try {
      const content = fs.readFileSync(this.currentFile.fsPath, "utf-8");
      const environment = JSON.parse(content);
      this.panel.webview.postMessage({ type: "loadEnvironment", environment });
    } catch (error) {
      console.error("Failed to load environment:", error);
      this.panel.webview.postMessage({
        type: "loadEnvironment",
        environment: { version: 1, chips: [], devices: [], networks: [] },
      });
    }
  }

  private async saveEnvironment(environment: unknown): Promise<void> {
    if (!this.currentFile) return;

    try {
      const content = JSON.stringify(environment, null, 2);
      fs.writeFileSync(this.currentFile.fsPath, content, "utf-8");
    } catch (error) {
      console.error("Failed to save environment:", error);
      vscode.window.showErrorMessage("Failed to save environment file");
    }
  }

  private async sendDeviceCatalog(): Promise<void> {
    try {
      // Try bundled data first
      const bundledDataPath = path.join(__dirname, "..", "..", "data", "devices.json");
      if (fs.existsSync(bundledDataPath)) {
        const content = fs.readFileSync(bundledDataPath, "utf-8");
        const data = JSON.parse(content) as { data: unknown[] };
        this.panel.webview.postMessage({ type: "loadDeviceCatalog", devices: data.data });
        return;
      }

      // Fallback to CDN if bundled data not available
      const response = await fetch("https://assets.ic10.dev/languages/EN/devices.json");
      const data = (await response.json()) as { data: unknown[] };
      this.panel.webview.postMessage({ type: "loadDeviceCatalog", devices: data.data });
    } catch (error) {
      console.error("Failed to load device catalog:", error);
      this.panel.webview.postMessage({ type: "loadDeviceCatalog", devices: [] });
    }
  }

  private static getHtml(webview: vscode.Webview, extensionUri: vscode.Uri): string {
    const scriptUri = webview.asWebviewUri(
      vscode.Uri.joinPath(extensionUri, "out", "webview", "webview.js"),
    );
    const styleUri = webview.asWebviewUri(
      vscode.Uri.joinPath(extensionUri, "out", "webview", "assets", "index.css"),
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

  public dispose(): void {
    IC10EditorPanel.currentPanel = undefined;
    this.panel.dispose();
    while (this.disposables.length) {
      const disposable = this.disposables.pop();
      if (disposable) disposable.dispose();
    }
  }
}
