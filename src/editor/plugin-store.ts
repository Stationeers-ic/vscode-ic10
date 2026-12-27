import { createHash, randomUUID } from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { DevicesByPrefabName } from "@stationeers-ic/ic10";

export const DEFAULT_PLUGIN_REPOSITORY: PluginRepository = {
  id: "official",
  name: "IC10 Device Plugins",
  url: "https://raw.githubusercontent.com/Stationeers-ic/ic10-device-plugins/main/catalog.json",
  custom: false,
};

export const DEFAULT_PLUGIN_DOWNLOAD_DIRECTORY = "~/.ic10/plugins";

export function resolvePluginDownloadDirectory(
  configured: string,
  environmentDirectory: string,
  homeDirectory = os.homedir(),
): string {
  const value = configured.trim() || DEFAULT_PLUGIN_DOWNLOAD_DIRECTORY;
  if (value === "~") return path.resolve(homeDirectory);
  if (value.startsWith("~/") || value.startsWith("~\\")) return path.resolve(homeDirectory, value.slice(2));
  return path.isAbsolute(value) ? path.normalize(value) : path.resolve(environmentDirectory, value);
}

export interface PluginRepository {
  id: string;
  name: string;
  url: string;
  custom: boolean;
}

export interface PluginCatalogEntry {
  schemaVersion: 1;
  apiVersion: 1;
  id: string;
  version: string;
  name: Record<string, string>;
  description: Record<string, string>;
  authors: string[];
  license: string;
  tags: string[];
  recommendedDevices: string[];
  homepage?: string;
  file: string;
  sha256: string;
  size: number;
}

export interface PluginCatalog {
  repositoryId: string;
  name: string;
  plugins: PluginCatalogEntry[];
}

export class PluginStoreError extends Error {
  constructor(
    message: string,
    public readonly requiresOverwrite = false,
  ) {
    super(message);
  }
}

const idPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const semver = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const metadataBlock = /\/\*\s*ic10-plugin\s*\r?\n([\s\S]*?)\r?\n\s*\*\//g;

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new PluginStoreError(message);
}

function httpsUrl(value: string, label: string): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new PluginStoreError(`${label} must be a valid HTTPS URL`);
  }
  assert(
    url.protocol === "https:" && !url.username && !url.password,
    `${label} must be an HTTPS URL without credentials`,
  );
  return url;
}

function localizedText(value: unknown, label: string): Record<string, string> {
  assert(value && typeof value === "object" && !Array.isArray(value), `${label} must be an object`);
  const entries = Object.entries(value as Record<string, unknown>);
  assert(
    entries.some(([locale]) => locale === "en"),
    `${label}.en is required`,
  );
  for (const [locale, text] of entries) {
    assert(/^[a-z]{2}(?:-[A-Za-z0-9]+)*$/.test(locale), `${label} has an invalid locale`);
    assert(typeof text === "string" && text.trim().length > 0, `${label}.${locale} must be non-empty`);
  }
  return value as Record<string, string>;
}

function stringArray(value: unknown, label: string, minimum = 0): string[] {
  assert(Array.isArray(value) && value.length >= minimum, `${label} must contain at least ${minimum} entries`);
  assert(
    value.every((entry) => typeof entry === "string" && entry.trim().length > 0),
    `${label} contains an empty entry`,
  );
  assert(new Set(value).size === value.length, `${label} contains duplicates`);
  return value as string[];
}

function manifest(value: unknown, label: string): Omit<PluginCatalogEntry, "file" | "sha256" | "size"> {
  assert(value && typeof value === "object" && !Array.isArray(value), `${label} must be an object`);
  const data = value as Record<string, unknown>;
  assert(data.schemaVersion === 1 && data.apiVersion === 1, `${label} uses an unsupported schema or API version`);
  assert(typeof data.id === "string" && data.id.length <= 64 && idPattern.test(data.id), `${label} has an invalid id`);
  assert(typeof data.version === "string" && semver.test(data.version), `${label} has an invalid SemVer version`);
  const tags = stringArray(data.tags, `${label}.tags`);
  assert(tags.length <= 12 && tags.every((tag) => /^[a-z0-9-]+$/.test(tag)), `${label}.tags must be lowercase slugs`);
  const recommendedDevices = stringArray(data.recommendedDevices, `${label}.recommendedDevices`);
  for (const device of recommendedDevices) {
    assert(Object.hasOwn(DevicesByPrefabName, device), `${label} recommends unknown device ${device}`);
  }
  if (data.homepage !== undefined) {
    assert(typeof data.homepage === "string", `${label}.homepage must be an HTTPS URL`);
    httpsUrl(data.homepage, `${label}.homepage`);
  }
  return {
    schemaVersion: 1,
    apiVersion: 1,
    id: data.id as string,
    version: data.version as string,
    name: localizedText(data.name, `${label}.name`),
    description: localizedText(data.description, `${label}.description`),
    authors: stringArray(data.authors, `${label}.authors`, 1),
    license: (() => {
      assert(typeof data.license === "string" && data.license.trim().length > 0, `${label}.license is required`);
      return data.license;
    })(),
    tags,
    recommendedDevices,
    ...(data.homepage === undefined ? {} : { homepage: data.homepage as string }),
  };
}

export function createCustomRepository(name: string, url: string): PluginRepository {
  const normalizedName = name.trim();
  assert(normalizedName.length > 0 && normalizedName.length <= 80, "Repository name must contain 1-80 characters");
  const normalizedUrl = httpsUrl(url.trim(), "Repository URL").toString();
  return {
    id: `custom-${createHash("sha256").update(normalizedUrl).digest("hex").slice(0, 12)}`,
    name: normalizedName,
    url: normalizedUrl,
    custom: true,
  };
}

export function pluginFileUrl(catalogUrl: string, file: string): string {
  assert(!file.includes("\\") && !file.startsWith("/") && file.endsWith(".cjs"), `Invalid plugin file path: ${file}`);
  const base = httpsUrl(catalogUrl, "Repository URL");
  const url = new URL(file, base);
  assert(url.protocol === "https:" && url.origin === base.origin, `Plugin file must use the catalog's HTTPS origin`);
  return url.toString();
}

export function parsePluginCatalog(value: unknown, repository: PluginRepository): PluginCatalog {
  assert(value && typeof value === "object" && !Array.isArray(value), `${repository.name}: catalog must be an object`);
  const data = value as Record<string, unknown>;
  assert(data.schemaVersion === 1, `${repository.name}: unsupported catalog schema`);
  assert(typeof data.name === "string" && data.name.trim().length > 0, `${repository.name}: catalog name is required`);
  assert(typeof data.repository === "string", `${repository.name}: repository URL is required`);
  httpsUrl(data.repository, `${repository.name}.repository`);
  assert(Array.isArray(data.plugins), `${repository.name}: plugins must be an array`);
  const plugins = data.plugins.map((candidate, index) => {
    const label = `${repository.name} plugin #${index + 1}`;
    const metadata = manifest(candidate, label);
    const entry = candidate as Record<string, unknown>;
    assert(typeof entry.file === "string", `${label}.file is required`);
    pluginFileUrl(repository.url, entry.file);
    assert(
      typeof entry.sha256 === "string" && /^[a-f0-9]{64}$/.test(entry.sha256),
      `${label}.sha256 must be 64 lowercase hex characters`,
    );
    assert(
      typeof entry.size === "number" && Number.isInteger(entry.size) && entry.size > 0 && entry.size <= 128 * 1024,
      `${label}.size is invalid`,
    );
    return { ...metadata, file: entry.file, sha256: entry.sha256, size: entry.size } as PluginCatalogEntry;
  });
  assert(
    new Set(plugins.map((plugin) => plugin.id)).size === plugins.length,
    `${repository.name}: duplicate plugin ids`,
  );
  return { repositoryId: repository.id, name: data.name, plugins };
}

export async function loadPluginCatalog(
  repository: PluginRepository,
  fetchImplementation: typeof fetch = fetch,
): Promise<PluginCatalog> {
  const response = await fetchImplementation(repository.url, { signal: AbortSignal.timeout(10_000) });
  assert(response.ok, `${repository.name}: catalog request failed with HTTP ${response.status}`);
  try {
    return parsePluginCatalog(await response.json(), repository);
  } catch (error) {
    if (error instanceof PluginStoreError) throw error;
    throw new PluginStoreError(
      `${repository.name}: invalid catalog JSON: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

export async function installCatalogPlugin(
  repository: PluginRepository,
  entry: PluginCatalogEntry,
  downloadDirectory: string,
  overwrite = false,
  fetchImplementation: typeof fetch = fetch,
): Promise<string> {
  const response = await fetchImplementation(pluginFileUrl(repository.url, entry.file), {
    signal: AbortSignal.timeout(15_000),
  });
  assert(response.ok, `${entry.id}: download failed with HTTP ${response.status}`);
  const source = await response.text();
  assert(Buffer.byteLength(source, "utf8") === entry.size, `${entry.id}: downloaded size does not match the catalog`);
  const hash = createHash("sha256").update(source, "utf8").digest("hex");
  assert(hash === entry.sha256, `${entry.id}: SHA-256 does not match the catalog`);
  const blocks = Array.from(source.matchAll(metadataBlock));
  assert(blocks.length === 1, `${entry.id}: exactly one embedded metadata block is required`);
  let embedded: Omit<PluginCatalogEntry, "file" | "sha256" | "size">;
  try {
    embedded = manifest(JSON.parse(blocks[0]![1]!), entry.id);
  } catch (error) {
    if (error instanceof PluginStoreError) throw error;
    throw new PluginStoreError(`${entry.id}: invalid embedded metadata JSON`);
  }
  assert(
    embedded.id === entry.id && embedded.version === entry.version,
    `${entry.id}: embedded id/version differs from the catalog`,
  );
  assert(/\bmodule\.exports\s*=/.test(source), `${entry.id}: module.exports factory is missing`);
  assert(
    !/\brequire\s*\(/.test(source) && !/\bimport\s*\(/.test(source),
    `${entry.id}: external imports are not allowed`,
  );

  const pluginsDirectory = path.resolve(downloadDirectory);
  const target = path.join(pluginsDirectory, `${entry.id}.cjs`);
  if (fs.existsSync(target) && !overwrite) {
    throw new PluginStoreError(`${entry.id}: ${target} already exists`, true);
  }
  fs.mkdirSync(pluginsDirectory, { recursive: true });
  const temporary = path.join(pluginsDirectory, `.${entry.id}.${randomUUID()}.tmp`);
  try {
    fs.writeFileSync(temporary, source, { encoding: "utf8", flag: "wx" });
    fs.renameSync(temporary, target);
  } finally {
    fs.rmSync(temporary, { force: true });
  }
  return target;
}
