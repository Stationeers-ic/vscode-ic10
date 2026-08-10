import { useMemo } from "react";
import { NETWORK_TYPES } from "../constants";
import { useEditorStore } from "../store";
import * as s from "../styles";
import { ChipsTab } from "./ChipsTab";
import { DevicesTab } from "./DevicesTab";
import { NetworksTab } from "./NetworksTab";
import { PropertyEditor } from "./PropertyEditor";

export function SidePanel() {
  const activeTab = useEditorStore((s) => s.activeTab);
  const setActiveTab = useEditorStore((s) => s.setActiveTab);
  const toggleSidePanel = useEditorStore((s) => s.toggleSidePanel);
  const selectedNodeId = useEditorStore((s) => s.selectedNodeId);

  // Parse selected node to determine what to show
  const selectedDeviceId = useMemo(() => {
    if (!selectedNodeId?.startsWith("device-")) return null;
    const id = Number.parseInt(selectedNodeId.replace("device-", ""), 10);
    return Number.isNaN(id) ? null : id;
  }, [selectedNodeId]);

  const selectedNetworkId = useMemo(() => {
    if (!selectedNodeId?.startsWith("network-")) return null;
    return selectedNodeId.replace("network-", "");
  }, [selectedNodeId]);

  // Helper to render header with back button and close button
  const renderHeader = (title: string) => (
    <div style={s.panelHeader}>
      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
        <button
          type="button"
          onClick={() => useEditorStore.getState().setSelectedNode(null)}
          style={s.iconButton}
          title="Back to list"
        >
          ←
        </button>
        <span style={s.sectionTitle}>{title}</span>
      </div>
      <button type="button" onClick={toggleSidePanel} style={s.iconButton} title="Close panel">
        ✕
      </button>
    </div>
  );

  // If a device is selected, show property editor
  if (selectedDeviceId !== null) {
    return (
      <div style={{ ...s.panelContainer, width: "320px" }}>
        {renderHeader("Device Properties")}
        <div style={{ flex: 1, overflow: "hidden" }}>
          <PropertyEditor deviceId={selectedDeviceId} />
        </div>
      </div>
    );
  }

  // If a network is selected, show network properties
  if (selectedNetworkId !== null) {
    return (
      <div style={{ ...s.panelContainer, width: "320px" }}>
        {renderHeader("Network Properties")}
        <div style={{ flex: 1, overflow: "auto", padding: "12px" }}>
          <NetworkDetails networkId={selectedNetworkId} />
        </div>
      </div>
    );
  }

  // Default: show tabs
  return (
    <div style={{ ...s.panelContainer, width: "300px" }}>
      {renderHeader("Properties")}

      {/* Tabs */}
      <div style={s.tabBar}>
        {[
          { id: "chips" as const, label: "Chips" },
          { id: "devices" as const, label: "Devices" },
          { id: "networks" as const, label: "Networks" },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            style={activeTab === tab.id ? s.tabButtonActive : s.tabButton}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div style={{ flex: 1, overflow: "auto", padding: "12px" }}>
        {activeTab === "chips" && <ChipsTab />}
        {activeTab === "devices" && <DevicesTab />}
        {activeTab === "networks" && <NetworksTab />}
      </div>
    </div>
  );
}

// Network details component
function NetworkDetails({ networkId }: { networkId: string }) {
  const networks = useEditorStore((s) => s.environment.networks);
  const devices = useEditorStore((s) => s.environment.devices);
  const updateNetwork = useEditorStore((s) => s.updateNetwork);
  const removeNetwork = useEditorStore((s) => s.removeNetwork);

  const network = useMemo(() => networks.find((n) => n.id === networkId), [networks, networkId]);

  const connectedDevices = useMemo(
    () => devices.filter((d) => d.ports.some((p) => p.network === networkId)),
    [devices, networkId],
  );

  if (!network) {
    return <div style={{ color: "var(--vscode-descriptionForeground)" }}>Network not found</div>;
  }

  const typeInfo = NETWORK_TYPES.find((t) => t.value === network.type) || NETWORK_TYPES[0];

  return (
    <div style={s.flexColumnGap}>
      {/* Network ID */}
      <div>
        <label htmlFor="network-id" style={{ ...s.label, display: "block", marginBottom: "4px" }}>
          Network ID:
        </label>
        <input
          id="network-id"
          type="text"
          value={network.id}
          onChange={(e) => updateNetwork(network.id, { id: e.target.value })}
          style={s.textInput}
        />
      </div>

      {/* Network Type */}
      <div>
        <label htmlFor="network-type" style={{ ...s.label, display: "block", marginBottom: "4px" }}>
          Type:
        </label>
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <div
            style={{
              width: "12px",
              height: "12px",
              borderRadius: "50%",
              backgroundColor: typeInfo.color,
            }}
          />
          <select
            id="network-type"
            value={network.type}
            onChange={(e) =>
              updateNetwork(network.id, { type: e.target.value as "data" | "power" | "pipe" | "pipeLiquid" | "chute" })
            }
            style={{ ...s.selectInput, flex: 1 }}
          >
            {NETWORK_TYPES.map((type) => (
              <option key={type.value} value={type.value}>
                {type.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Connected devices */}
      <div>
        <span style={{ ...s.label, display: "block", marginBottom: "4px" }}>
          Connected Devices ({connectedDevices.length}):
        </span>
        {connectedDevices.length === 0 ? (
          <div style={{ ...s.label, padding: "8px" }}>No devices connected</div>
        ) : (
          <div style={s.flexColumnGapSmall}>
            {connectedDevices.map((device) => (
              <button
                key={device.id}
                type="button"
                style={{ ...s.listItem, padding: "6px 8px", fontSize: "11px" }}
                onClick={() => useEditorStore.getState().setSelectedNode(`device-${device.id}`)}
              >
                <div style={s.sectionTitle}>{device.PrefabName}</div>
                <div style={s.label}>ID: {device.id}</div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Delete button */}
      <button
        type="button"
        onClick={() => {
          removeNetwork(network.id);
          useEditorStore.getState().setSelectedNode(null);
        }}
        style={s.dangerButton}
      >
        Delete Network
      </button>
    </div>
  );
}
