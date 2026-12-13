import * as fs from "node:fs/promises";
import * as path from "node:path";

export const VSCODE_ICONS_EXTENSION_ID = "vscode-icons-team.vscode-icons";
export const VSCODE_ICONS_APPLY_COMMAND = "vscode-icons.regenerateIcons";

export const IC10_ICON_FILES = [
  { source: "file-ic.svg", target: "file_type_ic.svg" },
  { source: "file-ic10.svg", target: "file_type_ic10.svg" },
  { source: "file-icx.svg", target: "file_type_icx.svg" },
  { source: "file-ic-json.svg", target: "file_type_ic-json.svg" },
  { source: "file-m-json.svg", target: "file_type_m-json.svg" },
] as const;

export const VSCODE_ICONS_FILE_ASSOCIATIONS = [
  { icon: "ic", extensions: ["ic"], format: "svg" },
  { icon: "ic10", extensions: ["ic10"], format: "svg" },
  { icon: "icx", extensions: ["icx"], format: "svg" },
  { icon: "ic-json", extensions: ["ic.json"], format: "svg" },
  { icon: "m-json", extensions: ["m.json"], format: "svg" },
] as const;

const managedExtensions = new Set<string>(
  VSCODE_ICONS_FILE_ASSOCIATIONS.flatMap((association) => association.extensions),
);

export function mergeVscodeIconsFileAssociations(current: unknown): unknown[] {
  const existing = Array.isArray(current) ? current : [];
  const preserved = existing.flatMap((association) => {
    if (typeof association !== "object" || association === null || !("extensions" in association)) {
      return [association];
    }
    const record = association as Record<string, unknown>;
    if (!Array.isArray(record.extensions)) {
      return [association];
    }
    const extensions = record.extensions.filter(
      (extension) => typeof extension !== "string" || !managedExtensions.has(extension),
    );
    if (extensions.length === record.extensions.length) {
      return [association];
    }
    return extensions.length > 0 ? [{ ...record, extensions }] : [];
  });
  return [...preserved, ...VSCODE_ICONS_FILE_ASSOCIATIONS];
}

export function resolveVscodeIconsDirectory(globalStoragePath: string, customIconFolderPath: string): string {
  const customRoot = customIconFolderPath.trim();
  const userDataPath = path.dirname(path.dirname(globalStoragePath));
  return path.join(customRoot || userDataPath, "vsicons-custom-icons");
}

export async function installVscodeIcons(options: {
  iconsSourcePath: string;
  globalStoragePath: string;
  customIconFolderPath: string;
  associations: unknown;
  updateAssociations: (associations: unknown[]) => PromiseLike<void>;
  applyCustomization: () => PromiseLike<void>;
}): Promise<void> {
  const iconsDirectory = resolveVscodeIconsDirectory(options.globalStoragePath, options.customIconFolderPath);
  await fs.mkdir(iconsDirectory, { recursive: true });
  await Promise.all(
    IC10_ICON_FILES.map(({ source, target }) =>
      fs.copyFile(path.join(options.iconsSourcePath, source), path.join(iconsDirectory, target)),
    ),
  );
  await options.updateAssociations(mergeVscodeIconsFileAssociations(options.associations));
  await options.applyCustomization();
}
