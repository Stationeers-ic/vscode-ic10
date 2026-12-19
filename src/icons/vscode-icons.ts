import * as vscode from "vscode";

import { installVscodeIcons, VSCODE_ICONS_APPLY_COMMAND, VSCODE_ICONS_EXTENSION_ID } from "./vscode-icons-config";

async function configureVscodeIcons(context: vscode.ExtensionContext): Promise<void> {
  const config = vscode.workspace.getConfiguration("vsicons");
  await installVscodeIcons({
    iconsSourcePath: context.asAbsolutePath("icons"),
    globalStoragePath: context.globalStorageUri.fsPath,
    customIconFolderPath: config.get<string>("customIconFolderPath", ""),
    associations: config.get<unknown>("associations.files", []),
    updateAssociations: (associations) =>
      config.update("associations.files", associations, vscode.ConfigurationTarget.Global),
    applyCustomization: async () => {
      await vscode.commands.executeCommand(VSCODE_ICONS_APPLY_COMMAND);
    },
  });
}

export function activateVscodeIconsIntegration(context: vscode.ExtensionContext): void {
  const updateAvailability = () => {
    const installed = vscode.extensions.getExtension(VSCODE_ICONS_EXTENSION_ID) !== undefined;
    void vscode.commands.executeCommand("setContext", "ic10.vscodeIconsInstalled", installed);
  };

  updateAvailability();
  context.subscriptions.push(vscode.extensions.onDidChange(updateAvailability));
  context.subscriptions.push(
    vscode.commands.registerCommand("ic10.configureVscodeIcons", async () => {
      if (!vscode.extensions.getExtension(VSCODE_ICONS_EXTENSION_ID)) {
        vscode.window.showWarningMessage("Install vscode-icons to configure IC10 file icons.");
        return;
      }
      try {
        await configureVscodeIcons(context);
        vscode.window.showInformationMessage("IC10 file icons configured for vscode-icons.");
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        vscode.window.showErrorMessage(`Failed to configure IC10 file icons for vscode-icons: ${message}`);
      }
    }),
  );
}
