import * as fs from "node:fs";
import * as path from "node:path";
import { Builer } from "@stationeers-ic/ic10";
import * as vscode from "vscode";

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
  private static isSaving = false;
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
      localResourceRoots: [vscode.Uri.joinPath(vscode.Uri.file(path.resolve(__dirname, "../..")), "out", "webview")],
    };

    // Set webview HTML
    webviewPanel.webview.html = this.getHtml(webviewPanel.webview);

    // Track current panel and URI
    IC10CustomEditorProvider.currentPanel = webviewPanel;
    IC10CustomEditorProvider.currentUri = document.uri;

    // Set context for keybindings
    vscode.commands.executeCommand("setContext", "ic10EnvironmentEditorVisible", true);

    // Handle visibility changes
    webviewPanel.onDidChangeViewState((e) => {
      vscode.commands.executeCommand("setContext", "ic10EnvironmentEditorVisible", e.webviewPanel.visible);
    });

    // Listen for document changes from outside and sync to webview
    const documentChangeListener = vscode.workspace.onDidChangeTextDocument((e) => {
      if (e.document.uri.toString() === document.uri.toString() && !IC10CustomEditorProvider.isSaving) {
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
          case "save":
            await this.saveEnvironment(document, message.environment);
            break;
        }
      },
      null,
      [],
    );

    // Send initial environment to webview
    await this.sendEnvironment(document, webviewPanel);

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
   * Transforms file→code for Builder, then sends to webview
   */
  private async sendEnvironment(document: vscode.TextDocument, webviewPanel: vscode.WebviewPanel): Promise<void> {
    try {
      const content = document.getText();
      const rawEnv = JSON.parse(content);

      // Transform .ic.json format to Builder format (file → code)
      const envForBuilder = this.transformFileToCode(rawEnv, document);

      // Create Builder instance
      const builder = Builer.from(JSON.stringify(envForBuilder));

      // Get data from Builder
      const environment = builder.toData();

      // Transform back to .ic.json format for webview (code → file)
      const environmentForWebview = this.transformCodeToFile(environment, rawEnv);

      webviewPanel.webview.postMessage({ type: "loadEnvironment", environment: environmentForWebview });
    } catch (error) {
      console.error("Failed to load environment:", error);
      webviewPanel.webview.postMessage({
        type: "loadEnvironment",
        environment: { version: 1, chips: [], devices: [], networks: [] },
      });
    }
  }

  /**
   * Save environment from webview to document
   * Uses WorkspaceEdit to update TextDocument (VS Code handles file write)
   */
  private async saveEnvironment(document: vscode.TextDocument, environment: unknown): Promise<void> {
    if (IC10CustomEditorProvider.isSaving) return;
    IC10CustomEditorProvider.isSaving = true;
    try {
      const envData = environment as {
        version: number;
        chips: Array<{ id: number; file?: string; code?: string }>;
        devices: unknown[];
        networks: unknown[];
      };

      // Parse webview env with Builder → canonical JSON
      const webviewEnvForBuilder = this.transformFileToCode(envData, document);
      const webviewBuilder = Builer.from(JSON.stringify(webviewEnvForBuilder));
      const webviewCanonical = webviewBuilder.toJson();

      // Parse file on disk with Builder → canonical JSON
      const fileContent = document.getText();
      const fileRawEnv = JSON.parse(fileContent);
      const fileEnvForBuilder = this.transformFileToCode(fileRawEnv, document);
      const fileBuilder = Builer.from(JSON.stringify(fileEnvForBuilder));
      const fileCanonical = fileBuilder.toJson();

      // If identical — file is already saved, no dirty state needed
      if (webviewCanonical === fileCanonical) {
        return;
      }

      // Different — transform back to .ic.json format and apply WorkspaceEdit
      const savedEnv = JSON.parse(webviewCanonical);
      const envToSave = this.transformCodeToFile(savedEnv, envData);
      const newContent = JSON.stringify(envToSave, null, 2);

      const edit = new vscode.WorkspaceEdit();
      const fullRange = new vscode.Range(document.positionAt(0), document.positionAt(document.getText().length));
      edit.replace(document.uri, fullRange, newContent);
      await vscode.workspace.applyEdit(edit);
    } catch (error) {
      console.error("Failed to save environment:", error);
    } finally {
      IC10CustomEditorProvider.isSaving = false;
    }
  }

  /**
   * Get default port name for a device
   */
  private getDefaultPortName(connections: string[]): string {
    if (connections.includes("Data Input")) return "Data Input";
    if (connections.includes("Power and Data Input")) return "Power and Data Input";
    if (connections.includes("Connection")) return "Connection";
    return connections[0] || "Connection";
  }

  /**
   * Transform .ic.json format (file) to Builder format (code)
   */
  private transformFileToCode(env: Record<string, unknown>, document: vscode.TextDocument): Record<string, unknown> {
    const chips = ((env.chips as Array<Record<string, unknown>>) || []).map((chip) => {
      const chipData = { ...chip };
      if (chipData.file && typeof chipData.file === "string") {
        // Read the .ic10 file content
        const filePath = path.resolve(path.dirname(document.uri.fsPath), chipData.file as string);
        if (fs.existsSync(filePath)) {
          chipData.code = fs.readFileSync(filePath, "utf-8");
        } else {
          chipData.code = "";
        }
        delete chipData.file;
      }
      return chipData;
    });

    // Convert "default" port names to actual port names
    const devices = ((env.devices as Array<Record<string, unknown>>) || []).map((device) => {
      const deviceData = { ...device };
      const ports = deviceData.ports as Array<{ port: string; network: string }> | undefined;
      if (ports) {
        deviceData.ports = ports.map((p) => {
          if (p.port === "default") {
            const { DEVICES } = require("@stationeers-ic/ic10");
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
   * Transform Builder format (code) to .ic.json format (file)
   */
  private transformCodeToFile(
    env: Record<string, unknown>,
    originalEnv: Record<string, unknown>,
  ): Record<string, unknown> {
    const originalChips = (originalEnv.chips as Array<Record<string, unknown>>) || [];
    const chips = ((env.chips as Array<Record<string, unknown>>) || []).map((chip, index) => {
      const chipData = { ...chip };
      if (chipData.code && typeof chipData.code === "string") {
        const originalChip = originalChips[index];
        if (originalChip?.file) {
          chipData.file = originalChip.file;
        } else {
          chipData.file = `chip${chipData.id || index + 1}.ic10`;
        }
        delete chipData.code;
      }
      return chipData;
    });

    // Convert default port names back to "default"
    const devices = ((env.devices as Array<Record<string, unknown>>) || []).map((device) => {
      const deviceData = { ...device };
      const ports = deviceData.ports as Array<{ port: string; network: string }> | undefined;
      if (ports) {
        deviceData.ports = ports.map((p) => {
          const { DEVICES } = require("@stationeers-ic/ic10");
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
