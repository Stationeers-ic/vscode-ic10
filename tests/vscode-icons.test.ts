import { describe, expect, test } from "bun:test";
import * as fs from "node:fs";
import * as path from "node:path";
import {
  IC10_ICON_FILES,
  installVscodeIcons,
  mergeVscodeIconsFileAssociations,
  resolveVscodeIconsDirectory,
  VSCODE_ICONS_FILE_ASSOCIATIONS,
} from "../src/icons/vscode-icons-config";

describe("vscode-icons integration", () => {
  test("adds all five IC10 file associations", () => {
    expect(mergeVscodeIconsFileAssociations([])).toEqual(VSCODE_ICONS_FILE_ASSOCIATIONS);
    expect(IC10_ICON_FILES.map((file) => file.target)).toEqual([
      "file_type_ic.svg",
      "file_type_ic10.svg",
      "file_type_icx.svg",
      "file_type_ic-json.svg",
      "file_type_m-json.svg",
    ]);
  });

  test("preserves unrelated custom associations", () => {
    const custom = { icon: "custom", extensions: ["custom"], format: "svg" };
    expect(mergeVscodeIconsFileAssociations([custom])).toEqual([custom, ...VSCODE_ICONS_FILE_ASSOCIATIONS]);
  });

  test("replaces only managed extensions in existing associations", () => {
    const custom = { icon: "old-ic", extensions: ["ic", "other"], format: "svg" };
    const obsolete = { icon: "old-environment", extensions: ["ic.json"], format: "svg" };
    expect(mergeVscodeIconsFileAssociations([custom, obsolete])).toEqual([
      { ...custom, extensions: ["other"] },
      ...VSCODE_ICONS_FILE_ASSOCIATIONS,
    ]);
  });

  test("is idempotent", () => {
    const once = mergeVscodeIconsFileAssociations([{ icon: "custom", extensions: ["custom"] }]);
    expect(mergeVscodeIconsFileAssociations(once)).toEqual(once);
  });

  test("uses the VS Code user directory by default", () => {
    expect(resolveVscodeIconsDirectory("/home/user/.config/Code/User/globalStorage/publisher.ic10", "")).toBe(
      "/home/user/.config/Code/User/vsicons-custom-icons",
    );
  });

  test("respects a configured custom icon parent directory", () => {
    expect(resolveVscodeIconsDirectory("/unused/globalStorage/publisher.ic10", "/team/icons")).toBe(
      "/team/icons/vsicons-custom-icons",
    );
  });

  test("copies icons, updates settings and applies vscode-icons customization", async () => {
    const temporaryDirectory = fs.mkdtempSync(path.join(__dirname, ".vscode-icons-"));
    let updatedAssociations: unknown[] = [];
    let customizationApplied = false;

    try {
      await installVscodeIcons({
        iconsSourcePath: path.join(__dirname, "..", "icons"),
        globalStoragePath: path.join(temporaryDirectory, "User", "globalStorage", "publisher.ic10"),
        customIconFolderPath: path.join(temporaryDirectory, "custom-root"),
        associations: [{ icon: "custom", extensions: ["custom"], format: "svg" }],
        updateAssociations: async (associations) => {
          updatedAssociations = associations;
        },
        applyCustomization: async () => {
          customizationApplied = true;
        },
      });

      const iconsDirectory = path.join(temporaryDirectory, "custom-root", "vsicons-custom-icons");
      for (const file of IC10_ICON_FILES) {
        const copied = fs.readFileSync(path.join(iconsDirectory, file.target), "utf-8");
        const source = fs.readFileSync(path.join(__dirname, "..", "icons", file.source), "utf-8");
        expect(copied).toBe(source);
      }
      expect(updatedAssociations).toEqual([
        { icon: "custom", extensions: ["custom"], format: "svg" },
        ...VSCODE_ICONS_FILE_ASSOCIATIONS,
      ]);
      expect(customizationApplied).toBe(true);
    } finally {
      fs.rmSync(temporaryDirectory, { recursive: true, force: true });
    }
  });
});
