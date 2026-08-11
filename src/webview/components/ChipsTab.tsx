import { Housing } from "@stationeers-ic/ic10";
import { useCallback } from "react";
import { deviceIdToNodeId } from "../constants";
import { useEditorStore } from "../store";
import * as s from "../styles";

export function ChipsTab() {
  const builder = useEditorStore((s) => s.builder);
  const _version = useEditorStore((s) => s.version);
  const fileNames = useEditorStore((s) => s.fileNames);
  const addChip = useEditorStore((s) => s.addChip);
  const removeChip = useEditorStore((s) => s.removeChip);

  const chips = Array.from(builder.Chips.values());
  const devices = Array.from(builder.Devices.values());

  const getChipDeviceCount = useCallback(
    (chipId: number) => {
      return devices.filter((d) => d instanceof Housing && d.chip?.id === chipId).length;
    },
    [devices],
  );

  return (
    <div>
      <div style={s.sectionHeader}>
        <span style={s.sectionTitle}>Chips ({chips.length})</span>
        <button type="button" onClick={addChip} style={s.addButton}>
          + Add
        </button>
      </div>

      {chips.length === 0 ? (
        <div style={s.emptyState}>No chips configured. Click "Add" to create one.</div>
      ) : (
        <div style={s.flexColumnGap}>
          {chips.map((chip) => {
            const deviceCount = getChipDeviceCount(chip.id);
            const fileName = fileNames.get(chip.id) || "";
            return (
              <div key={chip.id} style={s.card}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: "8px",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <span style={{ ...s.sectionTitle, fontSize: "12px" }}>Chip #{chip.id}</span>
                    {deviceCount > 0 && (
                      <span style={s.badge}>
                        {deviceCount} device{deviceCount !== 1 ? "s" : ""}
                      </span>
                    )}
                  </div>
                  <button type="button" onClick={() => removeChip(chip.id)} style={s.deleteButton} title="Remove chip">
                    ✕
                  </button>
                </div>

                <div style={s.flexColumnGapSmall}>
                  <label htmlFor={`chip-file-${chip.id}`} style={s.label}>
                    File path:
                  </label>
                  <input
                    id={`chip-file-${chip.id}`}
                    type="text"
                    value={fileName}
                    readOnly
                    placeholder="e.g., main.ic10"
                    style={{ ...s.textInput, opacity: 0.7 }}
                  />
                </div>

                {deviceCount > 0 && (
                  <div style={{ marginTop: "8px", fontSize: "10px", color: "var(--vscode-descriptionForeground)" }}>
                    Assigned to:
                    {devices
                      .filter((d) => d instanceof Housing && d.chip?.id === chip.id)
                      .map((d) => (
                        <button
                          key={d.id}
                          type="button"
                          style={{
                            ...s.iconButton,
                            padding: "2px 4px",
                            marginTop: "2px",
                            fontSize: "10px",
                            backgroundColor: "var(--vscode-editorWidget-background)",
                            textAlign: "left",
                          }}
                          onClick={() => useEditorStore.getState().setSelectedNode(deviceIdToNodeId(d.id))}
                        >
                          {d.rawData.PrefabName} (ID: {d.id})
                        </button>
                      ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
