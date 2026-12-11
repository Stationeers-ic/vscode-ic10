// IC10 Debug Provider - provides debug configuration and adapter factory
import * as fs from "node:fs";
import * as path from "node:path";
import type { CancellationToken, DebugConfiguration, DebugConfigurationProvider, ProviderResult } from "vscode";
import * as vscode from "vscode";
import { findEnvForChip } from "../lsp/helpers";
import { IC10DebugAdapter } from "./adapter";

// Debug configuration provider for IC10 files
export class IC10DebugProvider implements DebugConfigurationProvider {
  // Resolve debug configuration - fills in missing fields
  resolveDebugConfiguration(
    _folder: vscode.WorkspaceFolder | undefined,
    config: DebugConfiguration,
    _token?: CancellationToken,
  ): ProviderResult<DebugConfiguration> {
    if (!config.program) {
      const activeFile = vscode.window.activeTextEditor?.document.uri.fsPath;
      const extension = activeFile ? path.extname(activeFile).toLowerCase() : "";
      if (activeFile && (extension === ".ic10" || extension === ".ic")) {
        config.program = activeFile;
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
}

// Register debug provider and adapter factory
export function activateDebug(context: vscode.ExtensionContext): void {
  // Register configuration provider
  context.subscriptions.push(vscode.debug.registerDebugConfigurationProvider("ic10", new IC10DebugProvider()));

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
