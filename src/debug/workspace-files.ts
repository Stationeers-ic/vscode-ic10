import * as path from "node:path";

import * as vscode from "vscode";

const CHIP_FILE_PATTERN = "**/*.{ic10,ic}";
const EXCLUDED_DIRECTORIES = "**/{node_modules,.git,out,dist,.vscode-test,.worktrees}/**";

export async function getWorkspaceChipFiles(resourcePath: string): Promise<string[]> {
  const resourceUri = vscode.Uri.file(resourcePath);
  const folder = vscode.workspace.getWorkspaceFolder(resourceUri);
  const include = folder ? new vscode.RelativePattern(folder, CHIP_FILE_PATTERN) : CHIP_FILE_PATTERN;
  const files = await vscode.workspace.findFiles(include, EXCLUDED_DIRECTORIES);
  return files.map((file) => file.fsPath).sort((a, b) => a.localeCompare(b));
}

export function relativeChipFilePath(environmentPath: string, chipFilePath: string): string {
  return path.relative(path.dirname(environmentPath), chipFilePath).split(path.sep).join("/");
}
