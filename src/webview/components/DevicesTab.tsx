import { Housing } from "@stationeers-ic/ic10";
import { useCallback, useState } from "react";

import { useDeviceData } from "../hooks/useDeviceData";
import { getDeviceDisplayName } from "../logic/device-name";
import { useEditorStore } from "../store";
import { DeviceCatalog } from "./DeviceCatalog";
import { OpenSourceButton } from "./OpenSourceButton";
import "./DevicesTab.css";

export function DevicesTab() {
  const builder = useEditorStore((s) => s.builder);
  const _version = useEditorStore((s) => s.version);
  const addDevice = useEditorStore((s) => s.addDevice);
  const removeDevice = useEditorStore((s) => s.removeDevice);
  const setSelectedNode = useEditorStore((s) => s.setSelectedNode);
  const selectedNodeId = useEditorStore((s) => s.selectedNodeId);
  const fileNames = useEditorStore((s) => s.fileNames);

  const { allDevices } = useDeviceData();
  const devices = Array.from(builder.Devices.values());

  const [searchQuery, setSearchQuery] = useState("");
  const [showCatalog, setShowCatalog] = useState(false);
  const [filterTag, setFilterTag] = useState("");

  const handleAddDevice = useCallback(
    (catalogItem: { PrefabName: string; Title: string; connections: string[] }) => {
      addDevice({
        PrefabName: catalogItem.PrefabName,
        Title: catalogItem.Title,
        connections: catalogItem.connections,
      });
    },
    [addDevice],
  );

  const handleDeviceClick = useCallback(
    (deviceId: number) => {
      setSelectedNode(`device-${deviceId}`);
    },
    [setSelectedNode],
  );

  return (
    <div>
      <div className="devices-tab__header">
        <span className="devices-tab__header-title">Devices ({devices.length})</span>
        <button
          type="button"
          onClick={() => setShowCatalog(!showCatalog)}
          onMouseDown={(event) => {
            if (!showCatalog) event.preventDefault();
          }}
          className={`btn-add${showCatalog ? " btn-add--secondary" : ""}`}
        >
          {showCatalog ? "Cancel" : "+ Add"}
        </button>
      </div>

      {showCatalog && (
        <DeviceCatalog
          allDevices={allDevices}
          filterTag={filterTag}
          onFilterTagChange={setFilterTag}
          searchQuery={searchQuery}
          onSearchQueryChange={setSearchQuery}
          onAddDevice={handleAddDevice}
        />
      )}

      {devices.length === 0 ? (
        <div className="devices-tab__empty">No devices added. Click "+ Add" to browse the catalog.</div>
      ) : (
        <div className="flex-col-gap-sm">
          {devices.map((device) => {
            const isSelected = selectedNodeId === `device-${device.id}`;
            const isHousing = device instanceof Housing;
            const chipId = isHousing ? device.chip?.id : undefined;
            const connectedNetworks = new Set<string>();
            for (const entry of device.ports) {
              connectedNetworks.add(entry.network.id);
            }
            return (
              <div key={device.id} className={`devices-tab__item${isSelected ? " devices-tab__item--selected" : ""}`}>
                <div className="devices-tab__item-content">
                  <button
                    type="button"
                    className="devices-tab__item-select"
                    onClick={() => handleDeviceClick(device.id)}
                  >
                    <div className="devices-tab__item-info">
                      <div className="devices-tab__item-name">{getDeviceDisplayName(device)}</div>
                      <div className="devices-tab__item-meta">
                        ID: {device.id}
                        {chipId !== undefined && ` | Chip: ${chipId}`}
                      </div>
                      {connectedNetworks.size > 0 && (
                        <div className="devices-tab__item-networks">Networks: {[...connectedNetworks].join(", ")}</div>
                      )}
                    </div>
                  </button>
                  <div className="devices-tab__item-actions">
                    {chipId !== undefined && (
                      <OpenSourceButton
                        source={fileNames.get(chipId)}
                        kind="chip"
                        label={`Open source for ${getDeviceDisplayName(device)}`}
                      />
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        removeDevice(device.id);
                      }}
                      className="btn-delete"
                      title="Remove device"
                    >
                      ✕
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
