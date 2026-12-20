import * as fs from "node:fs";
import * as path from "node:path";

import * as vscode from "vscode";

const GUIDE_VIEW_TYPE = "ic10Guide";

let currentPanel: vscode.WebviewPanel | undefined;

function getGuideHtml(context: vscode.ExtensionContext): string {
  const locale = vscode.env.language || "en";
  const guideDir = path.join(context.extensionPath, "out", "guide");
  const filePath = path.join(guideDir, `${locale}.html`);
  const fallbackPath = path.join(guideDir, "en.html");
  return fs.readFileSync(fs.existsSync(filePath) ? filePath : fallbackPath, "utf-8");
}

export function showGuide(context: vscode.ExtensionContext): void {
  if (currentPanel) {
    currentPanel.reveal(vscode.ViewColumn.One);
    return;
  }

  currentPanel = vscode.window.createWebviewPanel(GUIDE_VIEW_TYPE, "IC10 Guide", vscode.ViewColumn.One, {
    enableScripts: false,
    retainContextWhenHidden: true,
  });

  currentPanel.webview.html = getGuideHtml(context);

  currentPanel.onDidDispose(
    () => {
      currentPanel = undefined;
    },
    null,
    context.subscriptions,
  );
}

export function maybeShowGuide(
  context: vscode.ExtensionContext,
  schedule: (callback: () => void) => void = (callback) => setTimeout(callback, 2000),
): void {
  const key = "ic10.guideVersion";
  const currentVersion = context.extension.packageJSON.version as string;
  const shownVersion = context.globalState.get<string>(key);
  if (shownVersion !== currentVersion) {
    void context.globalState.update(key, currentVersion);
    schedule(() => showGuide(context));
  }
}
