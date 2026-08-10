import { useCallback, useMemo } from "react";
import { useEditorStore } from "../store";
import type { NetworkType } from "../types";

const NETWORK_TYPES: Array<{ value: NetworkType; label: string; color: string }> = [
  { value: "data", label: "Data", color: "#3b82f6" },
  { value: "power", label: "Power", color: "#f97316" },
  { value: "pipe", label: "Pipe", color: "#22c55e" },
  { value: "pipeLiquid", label: "Pipe Liquid", color: "#06b6d4" },
  { value: "chute", label: "Chute", color: "#a855f7" },
];

export function NetworksTab() {
  const networks = useEditorStore((s) => s.environment.networks);
  const devices = useEditorStore((s) => s.environment.devices);
  const addNetwork = useEditorStore((s) => s.addNetwork);
  const _updateNetwork = useEditorStore((s) => s.updateNetwork);
  const removeNetwork = useEditorStore((s) => s.removeNetwork);
  const setSelectedNode = useEditorStore((s) => s.setSelectedNode);
  const selectedNodeId = useEditorStore((s) => s.selectedNodeId);

  const handleAddNetwork = useCallback(() => {
    const existingIds = networks.map((n) => n.id);
    let newId = "network1";
    let counter = 1;
    while (existingIds.includes(newId)) {
      counter++;
      newId = `network${counter}`;
    }
    addNetwork({
      id: newId,
      type: "data",
    });
  }, [networks, addNetwork]);

  const handleNetworkClick = useCallback(
    (networkId: string) => {
      setSelectedNode(`network-${networkId}`);
    },
    [setSelectedNode],
  );

  // Count devices per network
  const networkDeviceCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    networks.forEach((n) => {
      counts[n.id] = devices.filter((d) => d.ports.some((p) => p.network === n.id)).length;
    });
    return counts;
  }, [networks, devices]);

  return (
    <div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "12px",
        }}
      >
        <span style={{ fontWeight: 600 }}>Networks ({networks.length})</span>
        <button
          type="button"
          onClick={handleAddNetwork}
          style={{
            padding: "4px 8px",
            backgroundColor: "var(--vscode-button-background)",
            color: "var(--vscode-button-foreground)",
            border: "none",
            borderRadius: "2px",
            cursor: "pointer",
            fontSize: "12px",
          }}
        >
          + Add
        </button>
      </div>

      {networks.length === 0 ? (
        <div
          style={{
            color: "var(--vscode-descriptionForeground)",
            fontSize: "12px",
            textAlign: "center",
            padding: "20px",
          }}
        >
          No networks configured. Click "Add" to create one.
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
          {networks.map((network) => {
            const typeInfo = NETWORK_TYPES.find((t) => t.value === network.type) || NETWORK_TYPES[0];
            const deviceCount = networkDeviceCounts[network.id] || 0;
            const isSelected = selectedNodeId === `network-${network.id}`;

            return (
              <button
                key={network.id}
                type="button"
                onClick={() => handleNetworkClick(network.id)}
                style={{
                  display: "block",
                  width: "100%",
                  padding: "8px",
                  border: `1px solid ${isSelected ? "var(--vscode-focusBorder)" : "var(--vscode-widget-border)"}`,
                  borderRadius: "4px",
                  backgroundColor: isSelected
                    ? "var(--vscode-list-activeSelectionBackground)"
                    : "var(--vscode-editor-background)",
                  cursor: "pointer",
                  transition: "background-color 0.15s",
                  textAlign: "left",
                  color: "var(--vscode-foreground)",
                  fontSize: "inherit",
                }}
                onMouseEnter={(e) => {
                  if (!isSelected) {
                    (e.currentTarget as HTMLElement).style.backgroundColor = "var(--vscode-list-hoverBackground)";
                  }
                }}
                onMouseLeave={(e) => {
                  if (!isSelected) {
                    (e.currentTarget as HTMLElement).style.backgroundColor = "var(--vscode-editor-background)";
                  }
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                  }}
                >
                  <div style={{ flex: 1, overflow: "hidden" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "4px" }}>
                      <div
                        style={{
                          width: "10px",
                          height: "10px",
                          borderRadius: "50%",
                          backgroundColor: typeInfo.color,
                          flexShrink: 0,
                        }}
                      />
                      <span style={{ fontWeight: 600, fontSize: "12px" }}>{network.id}</span>
                      <span
                        style={{
                          fontSize: "9px",
                          padding: "1px 4px",
                          backgroundColor: typeInfo.color,
                          color: "#fff",
                          borderRadius: "2px",
                        }}
                      >
                        {typeInfo.label}
                      </span>
                    </div>
                    <div style={{ fontSize: "10px", color: "var(--vscode-descriptionForeground)" }}>
                      {deviceCount} device{deviceCount !== 1 ? "s" : ""} connected
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      removeNetwork(network.id);
                    }}
                    style={{
                      background: "none",
                      border: "none",
                      color: "var(--vscode-errorForeground)",
                      cursor: "pointer",
                      padding: "2px 6px",
                      fontSize: "12px",
                      opacity: 0.6,
                    }}
                    title="Remove network"
                  >
                    ✕
                  </button>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
