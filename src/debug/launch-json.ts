import * as fs from "node:fs";
import * as path from "node:path";

import type { OutputChannel, WorkspaceFolder } from "vscode";
import * as vscode from "vscode";

import { t } from "../i18n";

export function hasIc10LaunchConfiguration(source: string): boolean {
  return /["']type["']\s*:\s*["']ic10["']/i.test(source);
}

export function reportObsoleteLaunchJson(
  output: OutputChannel | undefined,
  folder?: WorkspaceFolder,
  showRecommendation = false,
): void {
  const folders = folder ? [folder] : (vscode.workspace.workspaceFolders ?? []);
  for (const workspaceFolder of folders) {
    const launchPath = path.join(workspaceFolder.uri.fsPath, ".vscode", "launch.json");
    try {
      if (!hasIc10LaunchConfiguration(fs.readFileSync(launchPath, "utf-8"))) continue;
    } catch {
      continue;
    }

    const message = t("launchJsonObsolete", { file: launchPath });
    output?.appendLine(`[Warning] ${message}`);
    if (showRecommendation) void vscode.window.showWarningMessage(message);
  }
}
