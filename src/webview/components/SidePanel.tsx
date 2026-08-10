import { useMemo } from "react";
import { useEditorStore } from "../store";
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

  // If a device is selected, show property editor
  if (selectedDeviceId !== null) {
    return (
      <div
        style={{
          width: "320px",
          height: "100%",
          borderLeft: "1px solid var(--vscode-widget-border)",
          backgroundColor: "var(--vscode-editorWidget-background)",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        {/* Header with back button */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "8px 12px",
            borderBottom: "1px solid var(--vscode-widget-border)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <button
              type="button"
              onClick={() => useEditorStore.getState().setSelectedNode(null)}
              style={{
                background: "none",
                border: "none",
                color: "var(--vscode-foreground)",
                cursor: "pointer",
                padding: "4px",
                fontSize: "14px",
              }}
              title="Back to list"
            >
              ←
            </button>
            <span style={{ fontWeight: 600 }}>Device Properties</span>
          </div>
          <button
            type="button"
            onClick={toggleSidePanel}
            style={{
              background: "none",
              border: "none",
              color: "var(--vscode-foreground)",
              cursor: "pointer",
              padding: "4px",
              fontSize: "14px",
            }}
            title="Close panel"
          >
            ✕
          </button>
        </div>

        {/* Property editor */}
        <div style={{ flex: 1, overflow: "hidden" }}>
          <PropertyEditor deviceId={selectedDeviceId} />
        </div>
      </div>
    );
  }

  // If a network is selected, show network properties
  if (selectedNetworkId !== null) {
    return (
      <div
        style={{
          width: "320px",
          height: "100%",
          borderLeft: "1px solid var(--vscode-widget-border)",
          backgroundColor: "var(--vscode-editorWidget-background)",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        {/* Header with back button */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "8px 12px",
            borderBottom: "1px solid var(--vscode-widget-border)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <button
              type="button"
              onClick={() => useEditorStore.getState().setSelectedNode(null)}
              style={{
                background: "none",
                border: "none",
                color: "var(--vscode-foreground)",
                cursor: "pointer",
                padding: "4px",
                fontSize: "14px",
              }}
              title="Back to list"
            >
              ←
            </button>
            <span style={{ fontWeight: 600 }}>Network Properties</span>
          </div>
          <button
            type="button"
            onClick={toggleSidePanel}
            style={{
              background: "none",
              border: "none",
              color: "var(--vscode-foreground)",
              cursor: "pointer",
              padding: "4px",
              fontSize: "14px",
            }}
            title="Close panel"
          >
            ✕
          </button>
        </div>

        {/* Network info */}
        <div style={{ flex: 1, overflow: "auto", padding: "12px" }}>
          <NetworkDetails networkId={selectedNetworkId} />
        </div>
      </div>
    );
  }

  // Default: show tabs
  return (
    <div
      style={{
        width: "300px",
        height: "100%",
        borderLeft: "1px solid var(--vscode-widget-border)",
        backgroundColor: "var(--vscode-editorWidget-background)",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}
    >
      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "8px 12px",
          borderBottom: "1px solid var(--vscode-widget-border)",
        }}
      >
        <span style={{ fontWeight: 600 }}>Properties</span>
        <button
          type="button"
          onClick={toggleSidePanel}
          style={{
            background: "none",
            border: "none",
            color: "var(--vscode-foreground)",
            cursor: "pointer",
            padding: "4px",
            fontSize: "14px",
          }}
          title="Close panel"
        >
          ✕
        </button>
      </div>

      {/* Tabs */}
      <div
        style={{
          display: "flex",
          borderBottom: "1px solid var(--vscode-widget-border)",
        }}
      >
        {[
          { id: "chips" as const, label: "Chips" },
          { id: "devices" as const, label: "Devices" },
          { id: "networks" as const, label: "Networks" },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            style={{
              flex: 1,
              padding: "8px",
              background: activeTab === tab.id ? "var(--vscode-tab-activeBackground)" : "transparent",
              border: "none",
              borderBottom: `2px solid ${activeTab === tab.id ? "var(--vscode-focusBorder)" : "transparent"}`,
              color: activeTab === tab.id ? "var(--vscode-tab-activeForeground)" : "var(--vscode-foreground)",
              cursor: "pointer",
              fontSize: "12px",
              fontWeight: activeTab === tab.id ? 600 : 400,
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div
        style={{
          flex: 1,
          overflow: "auto",
          padding: "12px",
        }}
      >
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

  const NETWORK_TYPES = [
    { value: "data", label: "Data", color: "#3b82f6" },
    { value: "power", label: "Power", color: "#f97316" },
    { value: "pipe", label: "Pipe", color: "#22c55e" },
    { value: "pipeLiquid", label: "Pipe Liquid", color: "#06b6d4" },
    { value: "chute", label: "Chute", color: "#a855f7" },
  ];

  const typeInfo = NETWORK_TYPES.find((t) => t.value === network.type) || NETWORK_TYPES[0];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
      {/* Network ID */}
      <div>
        <label
          htmlFor="network-id"
          style={{
            fontSize: "11px",
            color: "var(--vscode-descriptionForeground)",
            display: "block",
            marginBottom: "4px",
          }}
        >
          Network ID:
        </label>
        <input
          id="network-id"
          type="text"
          value={network.id}
          onChange={(e) => updateNetwork(network.id, { id: e.target.value })}
          style={{
            width: "100%",
            padding: "6px 8px",
            backgroundColor: "var(--vscode-input-background)",
            color: "var(--vscode-input-foreground)",
            border: "1px solid var(--vscode-input-border)",
            borderRadius: "2px",
            fontSize: "12px",
          }}
        />
      </div>

      {/* Network Type */}
      <div>
        <label
          htmlFor="network-type"
          style={{
            fontSize: "11px",
            color: "var(--vscode-descriptionForeground)",
            display: "block",
            marginBottom: "4px",
          }}
        >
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
            style={{
              flex: 1,
              padding: "6px 8px",
              backgroundColor: "var(--vscode-input-background)",
              color: "var(--vscode-input-foreground)",
              border: "1px solid var(--vscode-input-border)",
              borderRadius: "2px",
              fontSize: "12px",
            }}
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
        <span
          style={{
            fontSize: "11px",
            color: "var(--vscode-descriptionForeground)",
            display: "block",
            marginBottom: "4px",
          }}
        >
          Connected Devices ({connectedDevices.length}):
        </span>
        {connectedDevices.length === 0 ? (
          <div style={{ fontSize: "11px", color: "var(--vscode-descriptionForeground)", padding: "8px" }}>
            No devices connected
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
            {connectedDevices.map((device) => (
              <button
                key={device.id}
                type="button"
                style={{
                  display: "block",
                  width: "100%",
                  padding: "6px 8px",
                  backgroundColor: "var(--vscode-editor-background)",
                  borderRadius: "4px",
                  fontSize: "11px",
                  cursor: "pointer",
                  border: "none",
                  textAlign: "left",
                  color: "var(--vscode-foreground)",
                }}
                onClick={() => useEditorStore.getState().setSelectedNode(`device-${device.id}`)}
              >
                <div style={{ fontWeight: 600 }}>{device.PrefabName}</div>
                <div style={{ color: "var(--vscode-descriptionForeground)" }}>ID: {device.id}</div>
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
        style={{
          padding: "8px",
          backgroundColor: "var(--vscode-errorForeground)",
          color: "var(--vscode-editor-background)",
          border: "none",
          borderRadius: "2px",
          cursor: "pointer",
          fontSize: "12px",
          fontWeight: 600,
        }}
      >
        Delete Network
      </button>
    </div>
  );
}
