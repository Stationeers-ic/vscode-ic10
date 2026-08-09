import * as vscode from "vscode";
import type { CancellationToken, DebugConfiguration, DebugConfigurationProvider, ProviderResult } from "vscode";
import { IC10DebugAdapter } from "./adapter";
import { IC10DebugSession } from "./session";

export class IC10DebugProvider implements DebugConfigurationProvider {
  resolveDebugConfiguration(
    folder: vscode.WorkspaceFolder | undefined,
    config: DebugConfiguration,
    token?: CancellationToken,
  ): ProviderResult<DebugConfiguration> {
    if (!config.program) {
      return vscode.window.showErrorMessage("No IC10 file specified").then(() => undefined);
    }

    return config;
  }
}

export function activateDebug(context: vscode.ExtensionContext): void {
  context.subscriptions.push(vscode.debug.registerDebugConfigurationProvider("ic10", new IC10DebugProvider()));

  context.subscriptions.push(
    vscode.debug.registerDebugAdapterDescriptorFactory("ic10", {
      createDebugAdapterDescriptor(session: vscode.DebugSession): ProviderResult<vscode.DebugAdapterDescriptor> {
        const adapter = new IC10DebugAdapter();
        return new vscode.DebugAdapterInlineImplementation(adapter);
      },
    }),
  );
}
