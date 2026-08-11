import { Housing } from "@stationeers-ic/ic10";
import { useCallback, useMemo, useState } from "react";
import { type DeviceType, useDeviceData } from "../hooks/useDeviceData";
import { useEditorStore } from "../store";
import * as s from "../styles";

export function DevicesTab() {
  const builder = useEditorStore((s) => s.builder);
  const _version = useEditorStore((s) => s.version);
  const addDevice = useEditorStore((s) => s.addDevice);
  const removeDevice = useEditorStore((s) => s.removeDevice);
  const setSelectedNode = useEditorStore((s) => s.setSelectedNode);
  const selectedNodeId = useEditorStore((s) => s.selectedNodeId);

  const { allDevices } = useDeviceData();
  const devices = Array.from(builder.Devices.values());

  const [searchQuery, setSearchQuery] = useState("");
  const [showCatalog, setShowCatalog] = useState(false);
  const [filterTag, setFilterTag] = useState<string>("");

  // Get all unique tags from catalog
  const allTags = useMemo(() => {
    const tags = new Set<string>();
    for (const d of allDevices) {
      for (const t of d.tags) {
        tags.add(t);
      }
    }
    return Array.from(tags).sort();
  }, [allDevices]);

  // Filter catalog by search and tag
  const filteredCatalog = useMemo(() => {
    let result = allDevices;

    // Filter by tag
    if (filterTag) {
      result = result.filter((d) => d.tags.includes(filterTag));
    }

    // Filter by search
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      result = result.filter(
        (d) => d.Title.toLowerCase().includes(query) || d.PrefabName.toLowerCase().includes(query),
      );
    }

    return result;
  }, [allDevices, searchQuery, filterTag]);

  const handleAddDevice = useCallback(
    (catalogItem: DeviceType) => {
      addDevice({
        PrefabName: catalogItem.PrefabName,
        connections: catalogItem.connections,
      });
      setShowCatalog(false);
      setSearchQuery("");
      setFilterTag("");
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
      <div style={s.sectionHeader}>
        <span style={s.sectionTitle}>Devices ({devices.length})</span>
        <button
          type="button"
          onClick={() => setShowCatalog(!showCatalog)}
          style={{
            ...s.addButton,
            backgroundColor: showCatalog
              ? "var(--vscode-button-secondaryBackground)"
              : "var(--vscode-button-background)",
            color: showCatalog ? "var(--vscode-button-secondaryForeground)" : "var(--vscode-button-foreground)",
            border: `1px solid ${showCatalog ? "var(--vscode-button-secondaryBorder)" : "var(--vscode-button-border)"}`,
          }}
        >
          {showCatalog ? "Cancel" : "+ Add"}
        </button>
      </div>

      {/* Device Catalog */}
      {showCatalog && (
        <div style={{ ...s.card, marginBottom: "12px" }}>
          {/* Search */}
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search devices..."
            style={{ ...s.textInput, marginBottom: "8px" }}
          />

          {/* Tag filter */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: "4px", marginBottom: "8px" }}>
            <button
              type="button"
              onClick={() => setFilterTag("")}
              style={{
                padding: "2px 6px",
                backgroundColor: !filterTag ? "var(--vscode-focusBorder)" : "var(--vscode-button-secondaryBackground)",
                color: !filterTag ? "#fff" : "var(--vscode-button-secondaryForeground)",
                border: "none",
                borderRadius: "2px",
                cursor: "pointer",
                fontSize: "10px",
              }}
            >
              All
            </button>
            {allTags.slice(0, 10).map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setFilterTag(tag === filterTag ? "" : tag)}
                style={{
                  padding: "2px 6px",
                  backgroundColor:
                    tag === filterTag ? "var(--vscode-focusBorder)" : "var(--vscode-button-secondaryBackground)",
                  color: tag === filterTag ? "#fff" : "var(--vscode-button-secondaryForeground)",
                  border: "none",
                  borderRadius: "2px",
                  cursor: "pointer",
                  fontSize: "10px",
                }}
              >
                {tag}
              </button>
            ))}
          </div>

          {/* Device list */}
          <div style={{ maxHeight: "300px", overflow: "auto", ...s.flexColumnGapSmall }}>
            {filteredCatalog.length === 0 ? (
              <div style={{ padding: "12px", textAlign: "center", ...s.label, fontSize: "11px" }}>No devices found</div>
            ) : (
              filteredCatalog.slice(0, 100).map((item) => (
                <button
                  key={item.PrefabName}
                  type="button"
                  onClick={() => handleAddDevice(item)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    padding: "6px",
                    backgroundColor: "transparent",
                    border: "1px solid var(--vscode-widget-border)",
                    borderRadius: "2px",
                    cursor: "pointer",
                    textAlign: "left",
                    fontSize: "11px",
                    color: "var(--vscode-foreground)",
                    transition: "background-color 0.15s",
                  }}
                  onMouseEnter={(e) => {
                    (e.target as HTMLElement).style.backgroundColor = "var(--vscode-list-hoverBackground)";
                  }}
                  onMouseLeave={(e) => {
                    (e.target as HTMLElement).style.backgroundColor = "transparent";
                  }}
                >
                  {item.image && (
                    <img
                      src={item.image}
                      alt={item.Title}
                      style={{ width: "28px", height: "28px", objectFit: "contain" }}
                      onError={(e) => {
                        (e.target as HTMLImageElement).style.display = "none";
                      }}
                    />
                  )}
                  <div style={{ flex: 1, overflow: "hidden" }}>
                    <div
                      style={{ fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}
                    >
                      {item.Title}
                    </div>
                    <div style={{ fontSize: "9px", color: "var(--vscode-descriptionForeground)" }}>
                      {item.PrefabName}
                    </div>
                  </div>
                  {item.hasChip && <span style={{ ...s.badge, fontSize: "8px", padding: "2px 4px" }}>CHIP</span>}
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {/* Device list */}
      {devices.length === 0 ? (
        <div style={s.emptyState}>No devices added. Click "+ Add" to browse the catalog.</div>
      ) : (
        <div style={s.flexColumnGapSmall}>
          {devices.map((device) => {
            const isSelected = selectedNodeId === `device-${device.id}`;
            const isHousing = device instanceof Housing;
            const chipId = isHousing ? device.chip?.id : undefined;
            const connectedNetworks = new Set<string>();
            for (const entry of device.ports) {
              connectedNetworks.add(entry.network.id);
            }
            return (
              <button
                key={device.id}
                type="button"
                onClick={() => handleDeviceClick(device.id)}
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
                    <div
                      style={{
                        fontWeight: 600,
                        fontSize: "12px",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {device.rawData.PrefabName}
                    </div>
                    <div style={{ fontSize: "10px", color: "var(--vscode-descriptionForeground)" }}>
                      ID: {device.id}
                      {chipId !== undefined && ` | Chip: ${chipId}`}
                    </div>
                    {connectedNetworks.size > 0 && (
                      <div style={{ fontSize: "9px", color: "var(--vscode-terminal-ansiGreen)", marginTop: "2px" }}>
                        Networks: {[...connectedNetworks].join(", ")}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      removeDevice(device.id);
                    }}
                    style={s.deleteButton}
                    title="Remove device"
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
