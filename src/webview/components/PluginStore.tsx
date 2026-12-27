import { useEffect, useMemo, useRef, useState } from "react";

import type { PluginCatalog, PluginCatalogEntry, PluginRepository } from "../../editor/plugin-store";
import { getDeviceDisplayName } from "../logic/device-name";
import { useEditorStore } from "../store";
import { getVsCodeApi } from "../vscode";
import "./PluginStore.css";

interface PluginStoreProps {
  deviceId?: number;
}

interface PendingRequest {
  action: "install" | "add" | "remove";
  key?: string;
  attach?: boolean;
}

interface StoreResponse {
  type: "pluginStoreResponse";
  requestId: string;
  ok: boolean;
  action?: "installed" | "repositoryChanged";
  message?: string;
  requiresOverwrite?: boolean;
  pluginId?: string;
  version?: string;
  file?: string;
  attachDeviceId?: number;
}

interface CatalogMessage {
  type: "pluginStore";
  repositories: PluginRepository[];
  catalogs: PluginCatalog[];
  errors: Array<{ repositoryId: string; message: string }>;
}

function localized(value: Record<string, string>, locale: string): string {
  return value[locale] ?? value.en ?? Object.values(value)[0] ?? "";
}

export function PluginStore({ deviceId }: PluginStoreProps) {
  const builder = useEditorStore((state) => state.builder);
  const version = useEditorStore((state) => state.version);
  const setDevicePlugins = useEditorStore((state) => state.setDevicePlugins);
  const [repositories, setRepositories] = useState<PluginRepository[]>([]);
  const [catalogs, setCatalogs] = useState<PluginCatalog[]>([]);
  const [catalogErrors, setCatalogErrors] = useState<Array<{ repositoryId: string; message: string }>>([]);
  const [selectedRepository, setSelectedRepository] = useState("all");
  const [query, setQuery] = useState("");
  const [recommendedOnly, setRecommendedOnly] = useState(false);
  const [targetDeviceId, setTargetDeviceId] = useState<number | undefined>(deviceId);
  const [busy, setBusy] = useState<string | null>(null);
  const [overwrites, setOverwrites] = useState<string[]>([]);
  const [installed, setInstalled] = useState<Record<string, { file: string; version: string }>>({});
  const [operationError, setOperationError] = useState<{ key?: string; message: string } | null>(null);
  const [showRepositories, setShowRepositories] = useState(false);
  const [repositoryName, setRepositoryName] = useState("");
  const [repositoryUrl, setRepositoryUrl] = useState("");
  const pending = useRef(new Map<string, PendingRequest>());
  const requestCounter = useRef(0);
  const locale = navigator.language.toLowerCase().startsWith("ru") ? "ru" : "en";

  const devices = useMemo(() => Array.from(builder.Devices.values()), [builder, version]);
  const targetDevice = targetDeviceId === undefined ? undefined : builder.Devices.get(targetDeviceId);

  useEffect(() => {
    const handler = (event: MessageEvent) => {
      const message = event.data;
      if (message.type === "pluginStore") {
        const state = message as CatalogMessage;
        setRepositories(state.repositories);
        setCatalogs(state.catalogs);
        setCatalogErrors(state.errors);
        setBusy(null);
        return;
      }
      if (message.type !== "pluginStoreResponse") return;
      const response = message as StoreResponse;
      const request = pending.current.get(response.requestId);
      if (!request) return;
      pending.current.delete(response.requestId);
      setBusy(null);
      if (!response.ok) {
        if (request.key && response.requiresOverwrite) {
          setOverwrites((current) => (current.includes(request.key!) ? current : [...current, request.key!]));
        }
        setOperationError({ key: request.key, message: response.message ?? "Plugin store operation failed" });
        return;
      }
      setOperationError(null);
      if (response.action === "repositoryChanged") {
        setRepositoryName("");
        setRepositoryUrl("");
        return;
      }
      if (response.action === "installed" && request.key && response.file && response.version) {
        setInstalled((current) => ({
          ...current,
          [request.key!]: { file: response.file!, version: response.version! },
        }));
        setOverwrites((current) => current.filter((key) => key !== request.key));
        if (request.attach && response.attachDeviceId !== undefined) {
          const device = useEditorStore.getState().builder.Devices.get(response.attachDeviceId);
          if (device && !device.plugins.includes(response.file)) {
            setDevicePlugins(device.id, [...device.plugins, response.file]);
          }
        }
      }
    };
    window.addEventListener("message", handler);
    getVsCodeApi().postMessage({ type: "getPluginStore" });
    return () => window.removeEventListener("message", handler);
  }, [setDevicePlugins]);

  useEffect(() => {
    if (selectedRepository !== "all" && !repositories.some((repository) => repository.id === selectedRepository)) {
      setSelectedRepository("all");
    }
  }, [repositories, selectedRepository]);

  const entries = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return catalogs
      .flatMap((catalog) => {
        const repository = repositories.find((candidate) => candidate.id === catalog.repositoryId);
        if (!repository || (selectedRepository !== "all" && selectedRepository !== repository.id)) return [];
        return catalog.plugins.map((plugin) => ({ plugin, repository }));
      })
      .filter(({ plugin }) => {
        if (recommendedOnly && targetDevice && !plugin.recommendedDevices.includes(targetDevice.rawData.PrefabName)) {
          return false;
        }
        if (!normalizedQuery) return true;
        const searchable = [
          plugin.id,
          localized(plugin.name, locale),
          localized(plugin.description, locale),
          ...plugin.tags,
          ...plugin.recommendedDevices,
        ]
          .join(" ")
          .toLowerCase();
        return searchable.includes(normalizedQuery);
      })
      .sort((left, right) => {
        const leftRecommended = targetDevice
          ? left.plugin.recommendedDevices.includes(targetDevice.rawData.PrefabName)
          : false;
        const rightRecommended = targetDevice
          ? right.plugin.recommendedDevices.includes(targetDevice.rawData.PrefabName)
          : false;
        if (leftRecommended !== rightRecommended) return leftRecommended ? -1 : 1;
        return localized(left.plugin.name, locale).localeCompare(localized(right.plugin.name, locale));
      });
  }, [catalogs, repositories, selectedRepository, query, recommendedOnly, targetDevice, locale]);

  const request = (action: PendingRequest["action"], key?: string, attach?: boolean): string => {
    const requestId = `plugin-store-${++requestCounter.current}`;
    pending.current.set(requestId, { action, key, attach });
    return requestId;
  };

  const install = (repository: PluginRepository, plugin: PluginCatalogEntry, key: string, attach: boolean) => {
    setBusy(key);
    setOperationError(null);
    getVsCodeApi().postMessage({
      type: "installPlugin",
      requestId: request("install", key, attach),
      repository,
      plugin,
      attachDeviceId: attach ? targetDeviceId : undefined,
      overwrite: overwrites.includes(key),
    });
  };

  const addRepository = () => {
    setBusy("repositories");
    setOperationError(null);
    getVsCodeApi().postMessage({
      type: "addPluginRepository",
      requestId: request("add"),
      name: repositoryName,
      url: repositoryUrl,
    });
  };

  return (
    <div className="plugin-store">
      <div className="plugin-store__toolbar">
        <button
          type="button"
          onClick={() => setShowRepositories(!showRepositories)}
          className="btn-add btn-add--secondary"
        >
          Repositories ({repositories.length})
        </button>
        <button
          type="button"
          onClick={() => {
            setBusy("catalogs");
            getVsCodeApi().postMessage({ type: "getPluginStore" });
          }}
          className="btn-add btn-add--secondary"
        >
          Refresh
        </button>
        <button
          type="button"
          onClick={() => getVsCodeApi().postMessage({ type: "openPluginSettings" })}
          className="btn-add btn-add--secondary"
        >
          Plugin settings
        </button>
      </div>

      {showRepositories && (
        <div className="plugin-store__repositories">
          {repositories.map((repository) => (
            <div key={repository.id} className="plugin-store__repository">
              <div>
                <div className="plugin-store__repository-name">{repository.name}</div>
                <div className="plugin-store__repository-url">{repository.url}</div>
              </div>
              {repository.custom && (
                <button
                  type="button"
                  className="btn-delete"
                  title="Remove repository"
                  onClick={() => {
                    setBusy("repositories");
                    getVsCodeApi().postMessage({
                      type: "removePluginRepository",
                      requestId: request("remove"),
                      url: repository.url,
                    });
                  }}
                >
                  ×
                </button>
              )}
            </div>
          ))}
          <div className="plugin-store__repository-form">
            <input
              value={repositoryName}
              onChange={(event) => setRepositoryName(event.target.value)}
              placeholder="Repository name"
              className="text-input"
              aria-label="Repository name"
            />
            <input
              value={repositoryUrl}
              onChange={(event) => setRepositoryUrl(event.target.value)}
              placeholder="https://…/catalog.json"
              className="text-input"
              aria-label="Repository catalog URL"
            />
            <button
              type="button"
              onClick={addRepository}
              disabled={!repositoryName.trim() || !repositoryUrl.trim() || busy === "repositories"}
              className="btn-add"
            >
              Add repository
            </button>
          </div>
        </div>
      )}

      <select
        value={selectedRepository}
        onChange={(event) => setSelectedRepository(event.target.value)}
        className="select-input"
        aria-label="Plugin repository"
      >
        <option value="all">All repositories</option>
        {repositories.map((repository) => (
          <option key={repository.id} value={repository.id}>
            {repository.name}
          </option>
        ))}
      </select>

      <input
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search plugins, tags, or devices"
        className="text-input"
        aria-label="Search device plugins"
      />

      {deviceId === undefined && (
        <select
          value={targetDeviceId ?? ""}
          onChange={(event) => setTargetDeviceId(event.target.value ? Number(event.target.value) : undefined)}
          className="select-input"
          aria-label="Device to attach"
        >
          <option value="">Download only</option>
          {devices.map((device) => (
            <option key={device.id} value={device.id}>
              Attach to {getDeviceDisplayName(device)} (ID {device.id})
            </option>
          ))}
        </select>
      )}
      {targetDevice && (
        <label className="plugin-store__recommended-filter">
          <input
            type="checkbox"
            checked={recommendedOnly}
            onChange={(event) => setRecommendedOnly(event.target.checked)}
          />
          Recommended for {getDeviceDisplayName(targetDevice)}
        </label>
      )}

      {operationError && !operationError.key && <div className="plugin-store__error">{operationError.message}</div>}
      {catalogErrors.map((error, index) => (
        <div key={`${error.repositoryId}:${index}`} className="plugin-store__error">
          {error.message}
        </div>
      ))}

      <div className="plugin-store__results">
        {entries.length === 0 && <div className="tab-content__empty">No plugins found</div>}
        {entries.map(({ plugin, repository }) => {
          const key = `${repository.id}:${plugin.id}`;
          const recommended = targetDevice && plugin.recommendedDevices.includes(targetDevice.rawData.PrefabName);
          const downloaded = installed[key];
          const overwrite = overwrites.includes(key);
          return (
            <article key={key} className="plugin-store__card">
              <div className="plugin-store__card-header">
                <div>
                  <h3 className="plugin-store__name">{localized(plugin.name, locale)}</h3>
                  <div className="plugin-store__meta">
                    v{plugin.version} · {repository.name} · {plugin.license}
                  </div>
                </div>
                {recommended && <span className="plugin-store__badge">Recommended</span>}
              </div>
              <p className="plugin-store__description">{localized(plugin.description, locale)}</p>
              <div className="plugin-store__meta">By {plugin.authors.join(", ")}</div>
              {plugin.tags.length > 0 && <div className="plugin-store__tags">{plugin.tags.join(" · ")}</div>}
              {plugin.recommendedDevices.length > 0 && (
                <div className="plugin-store__devices">Devices: {plugin.recommendedDevices.join(", ")}</div>
              )}
              {downloaded && (
                <div className="plugin-store__installed">
                  Downloaded v{downloaded.version}: {downloaded.file}
                </div>
              )}
              {operationError?.key === key && <div className="plugin-store__error">{operationError.message}</div>}
              <div className="plugin-store__actions">
                {targetDeviceId !== undefined && (
                  <button
                    type="button"
                    onClick={() => install(repository, plugin, key, true)}
                    disabled={busy !== null}
                    className="btn-add"
                  >
                    {busy === key ? "Installing…" : overwrite ? "Overwrite & attach" : "Download & attach"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => install(repository, plugin, key, false)}
                  disabled={busy !== null}
                  className="btn-add btn-add--secondary"
                >
                  {overwrite ? "Overwrite" : "Download"}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
