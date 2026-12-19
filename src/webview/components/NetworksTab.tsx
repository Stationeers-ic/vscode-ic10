import type { NetworkType } from "@stationeers-ic/ic10";
import { useCallback, useState } from "react";

import { NETWORK_TYPES } from "../constants";
import { useEditorStore } from "../store";
import "./NetworksTab.css";

export function NetworksTab() {
  const builder = useEditorStore((s) => s.builder);
  const _version = useEditorStore((s) => s.version);
  const addNetwork = useEditorStore((s) => s.addNetwork);
  const removeNetwork = useEditorStore((s) => s.removeNetwork);
  const setSelectedNode = useEditorStore((s) => s.setSelectedNode);
  const selectedNodeId = useEditorStore((s) => s.selectedNodeId);
  const [newNetworkType, setNewNetworkType] = useState<NetworkType>("data");

  const networks = Array.from(builder.Networks.values());

  const handleNetworkClick = useCallback(
    (networkId: string) => {
      setSelectedNode(`network-${networkId}`);
    },
    [setSelectedNode],
  );

  return (
    <div>
      <div className="networks-tab__header">
        <span className="networks-tab__header-title">Networks ({networks.length})</span>
        <select
          value={newNetworkType}
          onChange={(event) => setNewNetworkType(event.target.value as NetworkType)}
          className="select-input"
          aria-label="New network type"
        >
          {NETWORK_TYPES.map((type) => (
            <option key={type.value} value={type.value}>
              {type.label}
            </option>
          ))}
        </select>
        <button type="button" onClick={() => addNetwork(newNetworkType)} className="btn-add">
          + Add
        </button>
      </div>

      {networks.length === 0 ? (
        <div className="networks-tab__empty">No networks configured. Click "Add" to create one.</div>
      ) : (
        <div className="flex-col-gap-sm">
          {networks.map((network) => {
            const typeInfo = NETWORK_TYPES.find((t) => t.value === network.type) || NETWORK_TYPES[0];
            const deviceCount = network.devices.size;
            const isSelected = selectedNodeId === `network-${network.id}`;

            return (
              <div
                key={network.id}
                className={`networks-tab__item${isSelected ? " networks-tab__item--selected" : ""}`}
              >
                <div className="networks-tab__item-content">
                  <button
                    type="button"
                    className="networks-tab__item-select"
                    onClick={() => handleNetworkClick(network.id)}
                  >
                    <div className="networks-tab__item-info">
                      <div className="networks-tab__item-header">
                        <div className="networks-tab__item-dot" style={{ backgroundColor: typeInfo.color }} />
                        <span className="networks-tab__item-id">{network.id}</span>
                        <span className="badge" style={{ backgroundColor: typeInfo.color }}>
                          {typeInfo.label}
                        </span>
                      </div>
                      <div className="networks-tab__item-count">
                        {deviceCount} device{deviceCount !== 1 ? "s" : ""} connected
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (
                        deviceCount > 2 &&
                        !window.confirm(`Delete network "${network.id}" and all connections of ${deviceCount} devices?`)
                      ) {
                        return;
                      }
                      if (removeNetwork(network.id)) setSelectedNode(null);
                    }}
                    className="btn-delete"
                    title="Remove network"
                  >
                    ✕
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
