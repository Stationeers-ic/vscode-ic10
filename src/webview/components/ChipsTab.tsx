import { useCallback } from "react";
import { useEditorStore } from "../store";

export function ChipsTab() {
  const chips = useEditorStore((s) => s.environment.chips);
  const addChip = useEditorStore((s) => s.addChip);
  const updateChip = useEditorStore((s) => s.updateChip);
  const removeChip = useEditorStore((s) => s.removeChip);
  const devices = useEditorStore((s) => s.environment.devices);

  const handleAddChip = useCallback(() => {
    const maxId = chips.reduce((max, c) => Math.max(max, c.id), 0);
    addChip({
      id: maxId + 1,
      file: "",
    });
  }, [chips, addChip]);

  const getChipDeviceCount = useCallback(
    (chipId: number) => {
      return devices.filter((d) => d.chip === chipId).length;
    },
    [devices],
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
        <span style={{ fontWeight: 600 }}>Chips ({chips.length})</span>
        <button
          type="button"
          onClick={handleAddChip}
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

      {chips.length === 0 ? (
        <div
          style={{
            color: "var(--vscode-descriptionForeground)",
            fontSize: "12px",
            textAlign: "center",
            padding: "20px",
          }}
        >
          No chips configured. Click "Add" to create one.
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          {chips.map((chip) => {
            const deviceCount = getChipDeviceCount(chip.id);
            return (
              <div
                key={chip.id}
                style={{
                  padding: "8px",
                  border: "1px solid var(--vscode-widget-border)",
                  borderRadius: "4px",
                  backgroundColor: "var(--vscode-editor-background)",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: "8px",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <span style={{ fontWeight: 600, fontSize: "12px" }}>Chip #{chip.id}</span>
                    {deviceCount > 0 && (
                      <span
                        style={{
                          fontSize: "9px",
                          padding: "1px 4px",
                          backgroundColor: "var(--vscode-terminal-ansiGreen)",
                          color: "#fff",
                          borderRadius: "2px",
                        }}
                      >
                        {deviceCount} device{deviceCount !== 1 ? "s" : ""}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => removeChip(chip.id)}
                    style={{
                      background: "none",
                      border: "none",
                      color: "var(--vscode-errorForeground)",
                      cursor: "pointer",
                      padding: "2px 6px",
                      fontSize: "12px",
                      opacity: 0.6,
                    }}
                    title="Remove chip"
                  >
                    ✕
                  </button>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                  <label
                    htmlFor={`chip-file-${chip.id}`}
                    style={{ fontSize: "11px", color: "var(--vscode-descriptionForeground)" }}
                  >
                    File path:
                  </label>
                  <input
                    id={`chip-file-${chip.id}`}
                    type="text"
                    value={chip.file || ""}
                    onChange={(e) => updateChip(chip.id, { file: e.target.value })}
                    placeholder="e.g., main.ic10"
                    style={{
                      padding: "6px 8px",
                      backgroundColor: "var(--vscode-input-background)",
                      color: "var(--vscode-input-foreground)",
                      border: "1px solid var(--vscode-input-border)",
                      borderRadius: "2px",
                      fontSize: "12px",
                    }}
                  />
                </div>

                {deviceCount > 0 && (
                  <div style={{ marginTop: "8px", fontSize: "10px", color: "var(--vscode-descriptionForeground)" }}>
                    Assigned to:
                    {devices
                      .filter((d) => d.chip === chip.id)
                      .map((d) => (
                        <div
                          key={d.id}
                          role="button"
                          tabIndex={0}
                          style={{
                            padding: "2px 4px",
                            marginTop: "2px",
                            backgroundColor: "var(--vscode-editorWidget-background)",
                            borderRadius: "2px",
                            cursor: "pointer",
                          }}
                          onClick={() => useEditorStore.getState().setSelectedNode(`device-${d.id}`)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              useEditorStore.getState().setSelectedNode(`device-${d.id}`);
                            }
                          }}
                        >
                          {d.PrefabName} (ID: {d.id})
                        </div>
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
