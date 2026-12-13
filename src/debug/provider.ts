// IC10 Debug Provider - provides debug configuration and adapter factory
import * as fs from "node:fs";
import * as path from "node:path";
import type { CancellationToken, DebugConfiguration, DebugConfigurationProvider, ProviderResult } from "vscode";
import * as vscode from "vscode";
import { IC10CustomEditorProvider } from "../editor/ic10-editor";
import { findEnvForChip } from "../lsp/helpers";
import { IC10DebugAdapter } from "./adapter";
import { getWorkspaceChipFiles } from "./workspace-files";

export function getActiveEnvironmentPath(): string | undefined {
  const tabInput = vscode.window.tabGroups.activeTabGroup.activeTab?.input;
  if (tabInput instanceof vscode.TabInputCustom && tabInput.viewType === IC10CustomEditorProvider.viewType) {
    const customPath = tabInput.uri.fsPath;
    if (customPath.toLowerCase().endsWith(".ic.json")) return customPath;
  }

  const activePath = vscode.window.activeTextEditor?.document.uri.fsPath;
  return activePath?.toLowerCase().endsWith(".ic.json") ? activePath : undefined;
}

export function createEnvironmentLaunchConfiguration(
  environmentPath: string,
  overrides: Partial<DebugConfiguration> = {},
): DebugConfiguration {
  const environment = JSON.parse(fs.readFileSync(environmentPath, "utf-8"));
  const chipFile = environment.chips?.[0]?.file;
  if (typeof chipFile !== "string" || chipFile.trim() === "") {
    throw new Error(`No chip file specified in ${path.basename(environmentPath)}`);
  }

  return {
    ...overrides,
    type: "ic10",
    request: "launch",
    name: overrides.name ?? "Debug IC10",
    program: path.resolve(path.dirname(environmentPath), chipFile),
    environment: environmentPath,
    stopOnEntry: overrides.stopOnEntry ?? true,
  };
}

export async function startActiveEnvironment(): Promise<boolean> {
  const environmentPath = getActiveEnvironmentPath();
  if (!environmentPath) {
    await vscode.window.showErrorMessage("No active IC10 environment file");
    return false;
  }

  try {
    const config = createEnvironmentLaunchConfiguration(environmentPath);
    config.stopOnEntry = vscode.workspace.getConfiguration("ic10").get<boolean>("debug.stopOnEntry", true);
    const folder = vscode.workspace.getWorkspaceFolder(vscode.Uri.file(environmentPath));
    return await vscode.debug.startDebugging(folder, config);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await vscode.window.showErrorMessage(`Could not launch IC10 environment: ${message}`);
    return false;
  }
}

// Debug configuration provider for IC10 files
export class IC10DebugProvider implements DebugConfigurationProvider {
  // Resolve debug configuration - fills in missing fields
  resolveDebugConfiguration(
    _folder: vscode.WorkspaceFolder | undefined,
    config: DebugConfiguration,
    _token?: CancellationToken,
  ): ProviderResult<DebugConfiguration> {
    config.type ??= "ic10";
    config.request ??= "launch";
    config.name ??= "Debug IC10";
    config.stopOnEntry ??= true;

    if (typeof config.program === "string" && config.program.toLowerCase().endsWith(".ic.json")) {
      const result = this.applyEnvironment(config, config.program);
      if (result) return result;
    }

    if (!config.program) {
      const activeFile = vscode.window.activeTextEditor?.document.uri.fsPath;
      const customEnvironment = getActiveEnvironmentPath();
      const activePath = customEnvironment ?? activeFile;
      const extension = activePath ? path.extname(activePath).toLowerCase() : "";

      if (activePath && extension === ".json" && activePath.toLowerCase().endsWith(".ic.json")) {
        const result = this.applyEnvironment(config, activePath);
        if (result) return result;
      } else if (activePath && (extension === ".ic10" || extension === ".ic")) {
        config.program = activePath;
      } else {
        return vscode.window.showErrorMessage("No IC10 file specified").then(() => undefined);
      }
    }

    // Auto-derive environment path from program path if not specified or file doesn't exist
    if (!config.environment || !fs.existsSync(config.environment as string)) {
      const programPath = config.program as string;
      config.environment = findEnvForChip(programPath, path.dirname(programPath));
    }

    return config;
  }

  private applyEnvironment(config: DebugConfiguration, environmentPath: string): Thenable<undefined> | undefined {
    try {
      Object.assign(config, createEnvironmentLaunchConfiguration(environmentPath, config));
      return undefined;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const displayMessage = message.startsWith("No chip file specified")
        ? message
        : `Could not launch IC10 environment: ${message}`;
      return vscode.window.showErrorMessage(displayMessage).then(() => undefined);
    }
  }
}

// Register debug provider and adapter factory
export function activateDebug(context: vscode.ExtensionContext): void {
  IC10DebugAdapter.workspaceChipFilesProvider = getWorkspaceChipFiles;
  // Register configuration provider
  context.subscriptions.push(vscode.debug.registerDebugConfigurationProvider("ic10", new IC10DebugProvider()));
  context.subscriptions.push(vscode.commands.registerCommand("ic10.debugEnvironment", startActiveEnvironment));

  // Register inline debug adapter factory
  context.subscriptions.push(
    vscode.debug.registerDebugAdapterDescriptorFactory("ic10", {
      createDebugAdapterDescriptor(_session: vscode.DebugSession): ProviderResult<vscode.DebugAdapterDescriptor> {
        const adapter = new IC10DebugAdapter();
        return new vscode.DebugAdapterInlineImplementation(adapter);
      },
    }),
  );
}
