import type { Device } from "@stationeers-ic/ic10";
import { useState } from "react";

import { useEditorStore } from "../store";
import { OpenSourceButton } from "./OpenSourceButton";
import "./PropertyEditor.css";

interface PluginsTabProps {
  device: Device;
}

export function PluginsTab({ device }: PluginsTabProps) {
  const pluginSourceFiles = useEditorStore((state) => state.pluginSourceFiles);
  const setDevicePlugins = useEditorStore((state) => state.setDevicePlugins);
  const setActiveTab = useEditorStore((state) => state.setActiveTab);
  const [draft, setDraft] = useState("");
  const listId = `device-plugin-files-${device.id}`;

  const update = (index: number, value: string) => {
    const plugins = [...device.plugins];
    plugins[index] = value;
    setDevicePlugins(device.id, plugins);
  };

  const move = (index: number, target: number) => {
    const plugins = [...device.plugins];
    [plugins[index], plugins[target]] = [plugins[target], plugins[index]];
    setDevicePlugins(device.id, plugins);
  };

  const add = () => {
    const source = draft.trim();
    if (!source) return;
    setDevicePlugins(device.id, [...device.plugins, source]);
    setDraft("");
  };

  return (
    <div className="tab-content">
      <div className="tab-content__hint">
        Scripts run in this order before the first IC10 line and after each global debugger step. Paths are relative to
        this environment file.
      </div>

      {device.plugins.length === 0 && <div className="tab-content__empty">No plugins attached</div>}
      {device.plugins.map((source, index) => (
        <div key={`${index}:${source}`} className="prop-card plugin-card">
          <div className="plugin-card__row">
            <span className="plugin-card__index">{index + 1}</span>
            <input
              defaultValue={source}
              onBlur={(event) => {
                if (event.target.value !== source) update(index, event.target.value);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
              }}
              className="text-input"
              aria-label={`Plugin ${index + 1} path`}
            />
            <OpenSourceButton source={source} kind="plugin" label={`Open plugin ${index + 1} source`} />
            <button
              type="button"
              onClick={() => move(index, index - 1)}
              disabled={index === 0}
              className="btn-add btn-add--secondary"
              aria-label={`Move plugin ${index + 1} up`}
              title="Move up"
            >
              ↑
            </button>
            <button
              type="button"
              onClick={() => move(index, index + 1)}
              disabled={index === device.plugins.length - 1}
              className="btn-add btn-add--secondary"
              aria-label={`Move plugin ${index + 1} down`}
              title="Move down"
            >
              ↓
            </button>
            <button
              type="button"
              onClick={() =>
                setDevicePlugins(
                  device.id,
                  device.plugins.filter((_, pluginIndex) => pluginIndex !== index),
                )
              }
              className="btn-delete"
              aria-label={`Remove plugin ${index + 1}`}
              title="Remove plugin"
            >
              ×
            </button>
          </div>
        </div>
      ))}

      <div className="plugin-add">
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") add();
          }}
          list={listId}
          placeholder="plugins/behavior.cjs"
          className="text-input"
          aria-label="New plugin path"
        />
        <datalist id={listId}>
          {pluginSourceFiles.map((file) => (
            <option key={file} value={file} />
          ))}
        </datalist>
        <button type="button" onClick={add} disabled={!draft.trim()} className="btn-add">
          Add plugin
        </button>
      </div>
      <button type="button" onClick={() => setActiveTab("store")} className="btn-add btn-add--secondary">
        Browse plugin store
      </button>
    </div>
  );
}
