// IC10 Debug Provider - provides debug configuration and adapter factory
import * as fs from "node:fs";
import * as path from "node:path";
import type { CancellationToken, DebugConfiguration, DebugConfigurationProvider, ProviderResult } from "vscode";
import * as vscode from "vscode";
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
      return vscode.window.showErrorMessage("No IC10 file specified").then(() => undefined);
    }

    // Auto-derive environment path from program path if not specified or file doesn't exist
    if (!config.environment || !fs.existsSync(config.environment as string)) {
      const programPath = config.program as string;
      config.environment = this.findEnvForChip(programPath);
    }

    return config;
  }

  private findEnvForChip(programPath: string): string {
    const dir = path.dirname(programPath);
    const base = path.basename(programPath, ".ic10");
    const defaultPath = path.join(dir, `${base}.ic.json`);

    // If default path exists, use it
    if (fs.existsSync(defaultPath)) {
      return defaultPath;
    }

    // Search for .ic.json files that contain this chip
    const normalizedProgram = path.normalize(programPath);
    let currentDir = dir;

    // Search up to 5 parent directories
    for (let i = 0; i < 5; i++) {
      // Find all .ic.json files in current directory
      const files = fs.readdirSync(currentDir).filter((f) => f.endsWith(".ic.json"));

      for (const file of files) {
        const envPath = path.join(currentDir, file);
        try {
          const content = fs.readFileSync(envPath, "utf-8");
          const env = JSON.parse(content);

          // Check if any chip references our program file
          if (env.chips && Array.isArray(env.chips)) {
            for (const chip of env.chips) {
              if (chip.file) {
                const chipFilePath = path.resolve(currentDir, chip.file);

                // Check if the file exists and matches
                if (fs.existsSync(chipFilePath) && path.normalize(chipFilePath) === normalizedProgram) {
                  // Check if there's a Housing connected to this chip
                  if (env.devices && Array.isArray(env.devices)) {
                    const hasHousing = env.devices.some(
                      (d: any) => d.chip === chip.id && d.PrefabName?.includes("Housing"),
                    );
                    if (hasHousing) {
                      return envPath;
                    }
                  }
                }
              }
            }
          }
        } catch {
          // Skip invalid JSON files
        }
      }

      // Move to parent directory
      const parentDir = path.dirname(currentDir);
      if (parentDir === currentDir) break;
      currentDir = parentDir;
    }

    // Fallback to default path (will show error)
    return defaultPath;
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
