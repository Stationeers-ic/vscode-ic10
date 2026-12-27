import * as fs from "node:fs";
import * as path from "node:path";

import type { CancellationToken, DebugConfiguration, DebugConfigurationProvider } from "vscode";
import * as vscode from "vscode";

import { IC10CustomEditorProvider } from "../editor/ic10-editor";
import { DEFAULT_PLUGIN_DOWNLOAD_DIRECTORY, resolvePluginDownloadDirectory } from "../editor/plugin-store";
import { t } from "../i18n";
import { compileIcxDocument, type IcxCompiledOutput, type IcxDocumentCompilation } from "../icx/compiler";
import { findEnvForChip } from "../lsp/helpers";
import { IC10DebugAdapter } from "./adapter";
import { reportObsoleteLaunchJson } from "./launch-json";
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
    throw new Error(t("noChipFile", { file: path.basename(environmentPath) }));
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
    await vscode.window.showErrorMessage(t("noActiveEnvironment"));
    return false;
  }
  try {
    const config = createEnvironmentLaunchConfiguration(environmentPath);
    config.stopOnEntry = vscode.workspace.getConfiguration("ic10").get<boolean>("debug.stopOnEntry", true);
    const folder = vscode.workspace.getWorkspaceFolder(vscode.Uri.file(environmentPath));
    return await vscode.debug.startDebugging(folder, config);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await vscode.window.showErrorMessage(t("launchFailed", { message }));
    return false;
  }
}

export class IC10DebugProvider implements DebugConfigurationProvider {
  constructor(private readonly warningsChannel?: vscode.OutputChannel) {}

  provideDebugConfigurations(): DebugConfiguration[] {
    return [
      {
        type: "ic10",
        request: "launch",
        name: "Debug IC10",
        program: "${file}",
        stopOnEntry: true,
      },
    ];
  }

  async resolveDebugConfiguration(
    _folder: vscode.WorkspaceFolder | undefined,
    config: DebugConfiguration,
    _token?: CancellationToken,
  ): Promise<DebugConfiguration | undefined> {
    reportObsoleteLaunchJson(this.warningsChannel, _folder);
    config.type ??= "ic10";
    config.request ??= "launch";
    config.name ??= "Debug IC10";
    config.stopOnEntry ??= true;

    if (typeof config.program === "string" && config.program.toLowerCase().endsWith(".icx")) {
      return this.applyIcx(config, config.program);
    }
    if (typeof config.program === "string" && config.program.toLowerCase().endsWith(".ic.json")) {
      return this.applyEnvironment(config, config.program);
    }

    if (!config.program) {
      const activeFile = vscode.window.activeTextEditor?.document.uri.fsPath;
      const customEnvironment = getActiveEnvironmentPath();
      const activePath = customEnvironment ?? activeFile;
      const extension = activePath ? path.extname(activePath).toLowerCase() : "";
      if (activePath && extension === ".json" && activePath.toLowerCase().endsWith(".ic.json")) {
        return this.applyEnvironment(config, activePath);
      } else if (activePath && extension === ".icx") {
        return this.applyIcx(config, activePath);
      } else if (activePath && (extension === ".ic10" || extension === ".ic")) {
        config.program = activePath;
      } else {
        await vscode.window.showErrorMessage(t("noDebugFile"));
        return undefined;
      }
    }

    if (!config.environment || !fs.existsSync(config.environment as string)) {
      const programPath = config.program as string;
      config.environment = findEnvForChip(programPath, path.dirname(programPath));
    }
    return config;
  }

  private async applyIcx(config: DebugConfiguration, sourcePath: string): Promise<DebugConfiguration | undefined> {
    let document = vscode.workspace.textDocuments.find((candidate) => candidate.uri.fsPath === sourcePath);
    try {
      document ??= await vscode.workspace.openTextDocument(vscode.Uri.file(sourcePath));
      const compilation = await compileIcxDocument(document, vscode.env.language);
      const failed = compilation.diagnostics.find((diagnostic) => diagnostic.severity === "error");
      if (failed) {
        const position = document.positionAt(failed.span.start);
        const detail = `${path.basename(sourcePath)}:${position.line + 1}:${position.character + 1} ${failed.code}: ${failed.message}`;
        await vscode.window.showErrorMessage(`${t("compileFailed")} ${detail}`);
        return undefined;
      }
      const environmentPath = this.icxEnvironmentPath(config, compilation);
      const output = this.selectIcxOutput(config, compilation, environmentPath);
      if (!output) return undefined;
      return {
        ...config,
        program: compilation.sourcePath,
        environment: environmentPath,
        ic10Program: output.path,
        icxSource: compilation.sourcePath,
        icxManifest: compilation.manifestPath,
        icxHousing: output.name,
        locale: vscode.env.language,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await vscode.window.showErrorMessage(t("launchFailed", { message }));
      return undefined;
    }
  }

  private icxEnvironmentPath(config: DebugConfiguration, compilation: IcxDocumentCompilation): string {
    if (typeof config.environment === "string" && config.environment) return config.environment;
    const sourceEnvironment = compilation.sourcePath.replace(/\.icx$/i, ".ic.json");
    if (fs.existsSync(sourceEnvironment)) return sourceEnvironment;
    const first = compilation.outputs[0];
    return first ? findEnvForChip(first.path, path.dirname(compilation.sourcePath)) : sourceEnvironment;
  }

  private selectIcxOutput(
    config: DebugConfiguration,
    compilation: IcxDocumentCompilation,
    environmentPath: string,
  ): IcxCompiledOutput | undefined {
    if (!compilation.outputs.length) {
      void vscode.window.showErrorMessage(t("noOutputs"));
      return undefined;
    }
    if (typeof config.housing === "string" && config.housing) {
      const output = compilation.outputs.find((candidate) => candidate.name === config.housing);
      if (output) return output;
      void vscode.window.showErrorMessage(
        t("unknownHousing", {
          name: config.housing,
          available: compilation.outputs.map((candidate) => candidate.name).join(", "),
        }),
      );
      return undefined;
    }
    if (compilation.outputs.length === 1) return compilation.outputs[0];
    try {
      const environment = JSON.parse(fs.readFileSync(environmentPath, "utf-8"));
      for (const chip of environment.chips ?? []) {
        if (typeof chip.file !== "string") continue;
        const chipPath = path.resolve(path.dirname(environmentPath), chip.file);
        const output = compilation.outputs.find(
          (candidate) => path.normalize(candidate.path) === path.normalize(chipPath),
        );
        if (output) return output;
      }
    } catch {
      // The debug session reports a missing or malformed environment with its source path.
    }
    return compilation.outputs[0];
  }

  private applyEnvironment(config: DebugConfiguration, environmentPath: string): DebugConfiguration | undefined {
    try {
      return createEnvironmentLaunchConfiguration(environmentPath, config);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      void vscode.window.showErrorMessage(message);
      return undefined;
    }
  }
}

export function activateDebug(context: vscode.ExtensionContext, warningsChannel: vscode.OutputChannel): void {
  IC10DebugAdapter.workspaceChipFilesProvider = getWorkspaceChipFiles;
  IC10DebugAdapter.workspaceTrustedProvider = () => vscode.workspace.isTrusted;
  IC10DebugAdapter.pluginDownloadDirectoryProvider = (environmentDirectory) => {
    const configured = vscode.workspace
      .getConfiguration("ic10", vscode.Uri.file(environmentDirectory))
      .get<string>("plugins.downloadDirectory", DEFAULT_PLUGIN_DOWNLOAD_DIRECTORY);
    return resolvePluginDownloadDirectory(configured, environmentDirectory);
  };
  reportObsoleteLaunchJson(warningsChannel, undefined, true);
  context.subscriptions.push(
    vscode.debug.registerDebugConfigurationProvider(
      "ic10",
      new IC10DebugProvider(warningsChannel),
      vscode.DebugConfigurationProviderTriggerKind.Dynamic,
    ),
  );
  context.subscriptions.push(vscode.commands.registerCommand("ic10.debugEnvironment", startActiveEnvironment));
  context.subscriptions.push(
    vscode.debug.registerDebugAdapterDescriptorFactory("ic10", {
      createDebugAdapterDescriptor(
        _session: vscode.DebugSession,
      ): vscode.ProviderResult<vscode.DebugAdapterDescriptor> {
        return new vscode.DebugAdapterInlineImplementation(new IC10DebugAdapter());
      },
    }),
  );
}
