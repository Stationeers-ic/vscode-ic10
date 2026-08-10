import { useCallback, useMemo } from "react";
import { NETWORK_TYPES } from "../constants";
import { useEditorStore } from "../store";
import * as s from "../styles";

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
      <div style={s.sectionHeader}>
        <span style={s.sectionTitle}>Networks ({networks.length})</span>
        <button type="button" onClick={handleAddNetwork} style={s.addButton}>
          + Add
        </button>
      </div>

      {networks.length === 0 ? (
        <div style={s.emptyState}>No networks configured. Click "Add" to create one.</div>
      ) : (
        <div style={s.flexColumnGapSmall}>
          {networks.map((network) => {
            const typeInfo = NETWORK_TYPES.find((t) => t.value === network.type) || NETWORK_TYPES[0];
            const deviceCount = networkDeviceCounts[network.id] || 0;
            const isSelected = selectedNodeId === `network-${network.id}`;

            return (
              <button
                key={network.id}
                type="button"
                onClick={() => handleNetworkClick(network.id)}
                style={isSelected ? s.listItemSelected : s.listItem}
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
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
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
                      <span style={{ ...s.sectionTitle, fontSize: "12px" }}>{network.id}</span>
                      <span style={{ ...s.badge, backgroundColor: typeInfo.color }}>{typeInfo.label}</span>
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
                    style={s.deleteButton}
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
