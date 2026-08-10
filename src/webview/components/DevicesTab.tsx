import { useCallback, useMemo, useState } from "react";
import { type DeviceInfo, useDeviceData } from "../hooks/useDeviceData";
import { useEditorStore } from "../store";

export function DevicesTab() {
  const devices = useEditorStore((s) => s.environment.devices);
  const addDevice = useEditorStore((s) => s.addDevice);
  const removeDevice = useEditorStore((s) => s.removeDevice);
  const setSelectedNode = useEditorStore((s) => s.setSelectedNode);
  const selectedNodeId = useEditorStore((s) => s.selectedNodeId);

  const { allDevices } = useDeviceData();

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
        (d) => d.title.toLowerCase().includes(query) || d.prefabName.toLowerCase().includes(query),
      );
    }

    return result;
  }, [allDevices, searchQuery, filterTag]);

  const handleAddDevice = useCallback(
    (catalogItem: DeviceInfo) => {
      const maxId = devices.reduce((max, d) => Math.max(max, d.id), 0);
      addDevice({
        id: maxId + 1,
        PrefabName: catalogItem.prefabName,
        ports: catalogItem.ports.map((p) => ({
          port: p.name,
          network: "",
        })),
      });
      setShowCatalog(false);
      setSearchQuery("");
      setFilterTag("");
    },
    [devices, addDevice],
  );

  const handleDeviceClick = useCallback(
    (deviceId: number) => {
      setSelectedNode(`device-${deviceId}`);
    },
    [setSelectedNode],
  );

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
        <span style={{ fontWeight: 600 }}>Devices ({devices.length})</span>
        <button
          type="button"
          onClick={() => setShowCatalog(!showCatalog)}
          style={{
            padding: "4px 8px",
            backgroundColor: showCatalog
              ? "var(--vscode-button-secondaryBackground)"
              : "var(--vscode-button-background)",
            color: showCatalog ? "var(--vscode-button-secondaryForeground)" : "var(--vscode-button-foreground)",
            border: `1px solid ${showCatalog ? "var(--vscode-button-secondaryBorder)" : "var(--vscode-button-border)"}`,
            borderRadius: "2px",
            cursor: "pointer",
            fontSize: "12px",
          }}
        >
          {showCatalog ? "Cancel" : "+ Add"}
        </button>
      </div>

      {/* Device Catalog */}
      {showCatalog && (
        <div
          style={{
            marginBottom: "12px",
            padding: "8px",
            border: "1px solid var(--vscode-widget-border)",
            borderRadius: "4px",
            backgroundColor: "var(--vscode-editor-background)",
          }}
        >
          {/* Search */}
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search devices..."
            style={{
              width: "100%",
              padding: "6px 8px",
              backgroundColor: "var(--vscode-input-background)",
              color: "var(--vscode-input-foreground)",
              border: "1px solid var(--vscode-input-border)",
              borderRadius: "2px",
              fontSize: "12px",
              marginBottom: "8px",
            }}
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
          <div
            style={{
              maxHeight: "300px",
              overflow: "auto",
              display: "flex",
              flexDirection: "column",
              gap: "4px",
            }}
          >
            {filteredCatalog.length === 0 ? (
              <div
                style={{
                  padding: "12px",
                  textAlign: "center",
                  color: "var(--vscode-descriptionForeground)",
                  fontSize: "11px",
                }}
              >
                No devices found
              </div>
            ) : (
              filteredCatalog.slice(0, 100).map((item) => (
                <button
                  key={item.prefabName}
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
                      alt={item.title}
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
                      {item.title}
                    </div>
                    <div style={{ fontSize: "9px", color: "var(--vscode-descriptionForeground)" }}>
                      {item.prefabName}
                    </div>
                  </div>
                  {item.hasChip && (
                    <span
                      style={{
                        fontSize: "8px",
                        padding: "2px 4px",
                        backgroundColor: "var(--vscode-terminal-ansiGreen)",
                        color: "#fff",
                        borderRadius: "2px",
                      }}
                    >
                      CHIP
                    </span>
                  )}
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {/* Device list */}
      {devices.length === 0 ? (
        <div
          style={{
            color: "var(--vscode-descriptionForeground)",
            fontSize: "12px",
            textAlign: "center",
            padding: "20px",
          }}
        >
          No devices added. Click "+ Add" to browse the catalog.
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
          {devices.map((device) => {
            const isSelected = selectedNodeId === `device-${device.id}`;
            return (
              <button
                key={device.id}
                type="button"
                onClick={() => handleDeviceClick(device.id)}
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
                    <div
                      style={{
                        fontWeight: 600,
                        fontSize: "12px",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {device.PrefabName}
                    </div>
                    <div style={{ fontSize: "10px", color: "var(--vscode-descriptionForeground)" }}>
                      ID: {device.id}
                      {device.chip !== undefined && ` | Chip: ${device.chip}`}
                    </div>
                    {device.ports.some((p) => p.network) && (
                      <div style={{ fontSize: "9px", color: "var(--vscode-terminal-ansiGreen)", marginTop: "2px" }}>
                        Networks: {[...new Set(device.ports.filter((p) => p.network).map((p) => p.network))].join(", ")}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      removeDevice(device.id);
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
