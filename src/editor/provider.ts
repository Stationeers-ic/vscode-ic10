import * as fs from "node:fs";
import * as path from "node:path";
import { Builer, DEVICES } from "@stationeers-ic/ic10";
import * as vscode from "vscode";

export class IC10EditorProvider implements vscode.WebviewPanelSerializer {
  public static readonly viewType = "ic10EnvironmentEditor";

  private static extensionUri: vscode.Uri;

  public static get currentPanel(): IC10EditorPanel | undefined {
    return IC10EditorPanel.currentPanel;
  }

  constructor(extensionUri: vscode.Uri) {
    IC10EditorProvider.extensionUri = extensionUri;
  }

  public static register(context: vscode.ExtensionContext): vscode.Disposable {
    IC10EditorProvider.extensionUri = context.extensionUri;
    const provider = new IC10EditorProvider(context.extensionUri);
    const disposable = vscode.window.registerWebviewPanelSerializer(IC10EditorProvider.viewType, provider);
    return disposable;
  }

  public async deserializeWebviewPanel(webviewPanel: vscode.WebviewPanel, _state: unknown): Promise<void> {
    const document = vscode.window.activeTextEditor?.document;
    if (document?.fileName.endsWith(".ic.json")) {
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

    const panel = vscode.window.createWebviewPanel(IC10EditorProvider.viewType, "IC10 Environment Editor", column, {
      enableScripts: true,
      retainContextWhenHidden: true,
      localResourceRoots: [vscode.Uri.joinPath(vscode.Uri.file(path.resolve(__dirname, "../..")), "out", "webview")],
    });

    await IC10EditorPanel.createOrShow(IC10EditorProvider.extensionUri, panel, uri);
  }
}

export class IC10EditorPanel {
  public static currentPanel: IC10EditorPanel | undefined;

  public static sendSaveCommand(): void {
    if (IC10EditorPanel.currentPanel) {
      IC10EditorPanel.currentPanel.panel.webview.postMessage({ type: "requestSave" });
    }
  }

  public readonly panel: vscode.WebviewPanel;
  private readonly extensionUri: vscode.Uri;
  private disposables: vscode.Disposable[] = [];
  private currentFile: vscode.Uri | undefined;
  private currentBuilder: Builer | undefined;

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
        console.log("[Provider] Received message:", message.type);
        switch (message.type) {
          case "getEnvironment":
            await this.sendEnvironment();
            break;
          case "save":
            console.log("[Provider] Saving environment...");
            await this.saveEnvironment(message.environment);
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

    // Set context for keybindings
    vscode.commands.executeCommand("setContext", "ic10EnvironmentEditorVisible", true);

    // Listen for visibility changes
    this.panel.onDidChangeViewState(
      (e) => {
        vscode.commands.executeCommand("setContext", "ic10EnvironmentEditorVisible", e.webviewPanel.visible);
      },
      null,
      this.disposables,
    );

    await this.sendEnvironment();
  }

  private async sendEnvironment(): Promise<void> {
    if (!this.currentFile) return;

    try {
      const content = fs.readFileSync(this.currentFile.fsPath, "utf-8");
      const rawEnv = JSON.parse(content);

      // Transform .ic.json format to Builder format
      // Replace 'file' field with 'code' field in chips
      const envForBuilder = this.transformFileToCode(rawEnv);

      // Create Builder instance
      this.currentBuilder = Builer.from(JSON.stringify(envForBuilder));

      // Get data from Builder
      const environment = this.currentBuilder.toData();

      // Transform back to .ic.json format for webview (code → file)
      const environmentForWebview = this.transformCodeToFile(environment, rawEnv);

      this.panel.webview.postMessage({ type: "loadEnvironment", environment: environmentForWebview });
    } catch (error) {
      console.error("Failed to load environment:", error);
      this.panel.webview.postMessage({
        type: "loadEnvironment",
        environment: { version: 1, chips: [], devices: [], networks: [] },
      });
    }
  }

  private async saveEnvironment(environment: unknown): Promise<void> {
    console.log("[Provider] saveEnvironment called, currentFile:", this.currentFile?.fsPath);
    if (!this.currentFile) {
      console.log("[Provider] No current file, aborting save");
      return;
    }

    try {
      const envData = environment as {
        version: number;
        chips: Array<{ id: number; file?: string; code?: string }>;
        devices: unknown[];
        networks: unknown[];
      };

      console.log("[Provider] Environment data:", JSON.stringify(envData).substring(0, 300));

      // Transform .ic.json format to Builder format
      const envForBuilder = this.transformFileToCode(envData);
      console.log("[Provider] Transformed for builder:", JSON.stringify(envForBuilder).substring(0, 300));

      // Create Builder from modified data
      const builder = Builer.from(JSON.stringify(envForBuilder));

      // Get JSON from Builder
      const jsonStr = builder.toJson();
      const savedEnv = JSON.parse(jsonStr);

      // Transform back to .ic.json format (code → file)
      const envToSave = this.transformCodeToFile(savedEnv, envData);

      // Write to file
      const content = JSON.stringify(envToSave, null, 2);
      console.log("[Provider] Writing to file:", this.currentFile.fsPath);
      fs.writeFileSync(this.currentFile.fsPath, content, "utf-8");
      console.log("[Provider] File saved successfully");

      vscode.window.showInformationMessage("Environment saved successfully");
      this.panel.webview.postMessage({ type: "saveComplete", success: true });
    } catch (error) {
      console.error("[Provider] Failed to save environment:", error);
      vscode.window.showErrorMessage(`Failed to save environment file: ${String(error)}`);
      this.panel.webview.postMessage({ type: "saveComplete", success: false, error: String(error) });
    }
  }

  /**
   * Get the default port name for a device based on its connections array.
   * Priority: "Data Input" → "Power and Data Input" → "Connection"
   */
  private getDefaultPortName(connections: string[]): string {
    if (connections.includes("Data Input")) return "Data Input";
    if (connections.includes("Power and Data Input")) return "Power and Data Input";
    if (connections.includes("Connection")) return "Connection";
    return connections[0] || "Connection";
  }

  /**
   * Transform .ic.json format (with 'file' field) to Builder format (with 'code' field)
   * Also converts "default" port names to actual port names
   */
  private transformFileToCode(env: Record<string, unknown>): Record<string, unknown> {
    const chips = ((env.chips as Array<Record<string, unknown>>) || []).map((chip) => {
      const chipData = { ...chip };
      if (chipData.file && typeof chipData.file === "string") {
        // Read the .ic10 file content
        const filePath = path.resolve(path.dirname(this.currentFile?.fsPath || ""), chipData.file as string);
        if (fs.existsSync(filePath)) {
          chipData.code = fs.readFileSync(filePath, "utf-8");
        } else {
          chipData.code = "";
        }
        delete chipData.file;
      }
      return chipData;
    });

    // Convert "default" port names to actual port names for the catalog
    const devices = ((env.devices as Array<Record<string, unknown>>) || []).map((device) => {
      const deviceData = { ...device };
      const ports = deviceData.ports as Array<{ port: string; network: string }> | undefined;
      if (ports) {
        deviceData.ports = ports.map((p) => {
          if (p.port === "default") {
            // Find the device in catalog to get its connections
            const deviceInfo = Object.values(DEVICES).find(
              (d: unknown) => (d as Record<string, unknown>)?.PrefabName === deviceData.PrefabName,
            ) as Record<string, unknown> | undefined;
            if (deviceInfo?.connections && Array.isArray(deviceInfo.connections)) {
              return { ...p, port: this.getDefaultPortName(deviceInfo.connections as string[]) };
            }
          }
          return p;
        });
      }
      return deviceData;
    });

    return {
      version: env.version,
      chips,
      devices,
      networks: env.networks || [],
    };
  }

  /**
   * Transform Builder format (with 'code' field) back to .ic.json format (with 'file' field)
   * Also converts default port names back to "default"
   */
  private transformCodeToFile(
    env: Record<string, unknown>,
    originalEnv: Record<string, unknown>,
  ): Record<string, unknown> {
    const originalChips = (originalEnv.chips as Array<Record<string, unknown>>) || [];
    const chips = ((env.chips as Array<Record<string, unknown>>) || []).map((chip, index) => {
      const chipData = { ...chip };
      if (chipData.code && typeof chipData.code === "string") {
        // Get original file path or generate one
        const originalChip = originalChips[index];
        if (originalChip?.file) {
          chipData.file = originalChip.file;
        } else {
          // Generate a default file name
          chipData.file = `chip${chipData.id || index + 1}.ic10`;
        }
        delete chipData.code;
      }
      return chipData;
    });

    // Convert default port names back to "default" for .ic.json format
    const devices = ((env.devices as Array<Record<string, unknown>>) || []).map((device) => {
      const deviceData = { ...device };
      const ports = deviceData.ports as Array<{ port: string; network: string }> | undefined;
      if (ports) {
        deviceData.ports = ports.map((p) => {
          // Check if this port is the default port for this device type
          const deviceInfo = Object.values(DEVICES).find(
            (d: unknown) => (d as Record<string, unknown>)?.PrefabName === deviceData.PrefabName,
          ) as Record<string, unknown> | undefined;
          if (deviceInfo?.connections && Array.isArray(deviceInfo.connections)) {
            const defaultPort = this.getDefaultPortName(deviceInfo.connections as string[]);
            if (p.port === defaultPort) {
              return { ...p, port: "default" };
            }
          }
          return p;
        });
      }
      return deviceData;
    });

    return {
      version: env.version,
      chips,
      devices,
      networks: env.networks || [],
    };
  }

  private static getHtml(webview: vscode.Webview, extensionUri: vscode.Uri): string {
    const scriptUri = webview.asWebviewUri(vscode.Uri.joinPath(extensionUri, "out", "webview", "webview.js"));
    const styleUri = webview.asWebviewUri(vscode.Uri.joinPath(extensionUri, "out", "webview", "assets", "index.css"));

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
    vscode.commands.executeCommand("setContext", "ic10EnvironmentEditorVisible", false);
    this.panel.dispose();
    while (this.disposables.length) {
      const disposable = this.disposables.pop();
      if (disposable) disposable.dispose();
    }
  }
}
