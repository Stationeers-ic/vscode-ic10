import { afterEach, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import {
  createCustomRepository,
  installCatalogPlugin,
  loadPluginCatalog,
  parsePluginCatalog,
  pluginFileUrl,
  resolvePluginDownloadDirectory,
  type PluginCatalogEntry,
} from "../src/editor/plugin-store";

const directories: string[] = [];

afterEach(() => {
  for (const directory of directories.splice(0)) fs.rmSync(directory, { recursive: true, force: true });
});

const repository = createCustomRepository("Test repository", "https://example.test/catalog.json");
const metadata = {
  schemaVersion: 1 as const,
  apiVersion: 1 as const,
  id: "test-behavior",
  version: "1.2.3",
  name: { en: "Test behavior", ru: "Тестовое поведение" },
  description: { en: "Changes a device property" },
  authors: ["Test author"],
  license: "MIT",
  tags: ["test"],
  recommendedDevices: ["StructureFurnace"],
  homepage: "https://example.test/plugin",
};

function source(): string {
  return `/* ic10-plugin\n${JSON.stringify(metadata, null, 2)}\n*/\nmodule.exports = () => ({ tick({ device }) { device.props.forceWrite("Activate", 1); } });\n`;
}

function entry(): PluginCatalogEntry {
  const code = source();
  return {
    ...metadata,
    file: "plugins/test-behavior.cjs",
    sha256: createHash("sha256").update(code, "utf8").digest("hex"),
    size: Buffer.byteLength(code, "utf8"),
  };
}

function catalog() {
  return {
    schemaVersion: 1,
    name: "Test catalog",
    repository: "https://example.test/repository",
    plugins: [entry()],
  };
}

function fetchWith(body: unknown, status = 200): typeof fetch {
  return (async () =>
    new Response(typeof body === "string" ? body : JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json" },
    })) as typeof fetch;
}

describe("Device plugin store", () => {
  test("resolves shared, home, and environment-relative download directories", () => {
    expect(resolvePluginDownloadDirectory("~/.ic10/plugins", "/project", "/home/user")).toBe(
      path.resolve("/home/user", ".ic10", "plugins"),
    );
    expect(resolvePluginDownloadDirectory("", "/project", "/home/user")).toBe(
      path.resolve("/home/user", ".ic10", "plugins"),
    );
    expect(resolvePluginDownloadDirectory("plugins", "/project", "/home/user")).toBe(path.resolve("/project/plugins"));
    expect(resolvePluginDownloadDirectory("/shared/plugins", "/project", "/home/user")).toBe(
      path.resolve("/shared/plugins"),
    );
  });

  test("loads and validates a catalog", async () => {
    const result = await loadPluginCatalog(repository, fetchWith(catalog()));

    expect(result.repositoryId).toBe(repository.id);
    expect(result.plugins).toHaveLength(1);
    expect(result.plugins[0]).toMatchObject({ id: "test-behavior", version: "1.2.3" });
  });

  test("rejects unknown recommended devices and duplicate ids", () => {
    const invalid = catalog();
    invalid.plugins[0].recommendedDevices = ["MissingDevice"];
    expect(() => parsePluginCatalog(invalid, repository)).toThrow("unknown device MissingDevice");

    const duplicate = { ...catalog(), plugins: [entry(), entry()] };
    expect(() => parsePluginCatalog(duplicate, repository)).toThrow("duplicate plugin ids");
  });

  test("restricts repositories and downloads to HTTPS paths", () => {
    expect(() => createCustomRepository("Unsafe", "http://example.test/catalog.json")).toThrow("HTTPS");
    expect(() => pluginFileUrl(repository.url, "../outside.cjs")).not.toThrow();
    expect(() => pluginFileUrl(repository.url, "https://other.test/plugin.cjs")).toThrow("origin");
    expect(() => pluginFileUrl(repository.url, "/absolute/plugin.cjs")).toThrow("Invalid plugin file path");
  });

  test("reports HTTP catalog errors", async () => {
    await expect(loadPluginCatalog(repository, fetchWith("missing", 404))).rejects.toThrow("HTTP 404");
  });

  test("installs a verified single-file plugin and requires explicit overwrite", async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "ic10-plugin-store-"));
    directories.push(directory);
    const plugin = entry();

    const downloadDirectory = path.join(directory, "shared");
    const file = await installCatalogPlugin(repository, plugin, downloadDirectory, false, fetchWith(source()));
    expect(file).toBe(path.join(downloadDirectory, "test-behavior.cjs"));
    expect(fs.readFileSync(file, "utf8")).toBe(source());

    await expect(
      installCatalogPlugin(repository, plugin, downloadDirectory, false, fetchWith(source())),
    ).rejects.toMatchObject({ requiresOverwrite: true });
    await expect(
      installCatalogPlugin(repository, plugin, downloadDirectory, true, fetchWith(source())),
    ).resolves.toBe(file);
  });

  test("rejects a hash mismatch before writing a file", async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "ic10-plugin-store-"));
    directories.push(directory);
    const plugin = { ...entry(), sha256: "0".repeat(64) };

    await expect(
      installCatalogPlugin(repository, plugin, directory, false, fetchWith(source())),
    ).rejects.toThrow("SHA-256");
    expect(fs.existsSync(path.join(directory, "test-behavior.cjs"))).toBe(false);
  });

  test("rejects external imports from downloaded plugins", async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "ic10-plugin-store-"));
    directories.push(directory);
    const imported = `${source()}\nconst fs = require("node:fs");\n`;
    const plugin = {
      ...entry(),
      sha256: createHash("sha256").update(imported, "utf8").digest("hex"),
      size: Buffer.byteLength(imported, "utf8"),
    };

    await expect(
      installCatalogPlugin(repository, plugin, directory, false, fetchWith(imported)),
    ).rejects.toThrow("forbidden module loading");
  });
});
