import { Housing } from "@stationeers-ic/ic10";
import { useCallback } from "react";

import { deviceIdToNodeId } from "../constants";
import { getDeviceDisplayName } from "../logic/device-name";
import { useEditorStore } from "../store";
import { OpenSourceButton } from "./OpenSourceButton";
import "./ChipsTab.css";

export function ChipsTab() {
  const builder = useEditorStore((s) => s.builder);
  const _version = useEditorStore((s) => s.version);
  const fileNames = useEditorStore((s) => s.fileNames);
  const chipSourceFiles = useEditorStore((s) => s.chipSourceFiles);
  const addChip = useEditorStore((s) => s.addChip);
  const removeChip = useEditorStore((s) => s.removeChip);
  const renameChipFile = useEditorStore((s) => s.renameChipFile);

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
      <div className="chips-tab__header">
        <span className="chips-tab__header-title">Chips ({chips.length})</span>
        <button type="button" onClick={addChip} className="btn-add">
          + Add
        </button>
      </div>

      {chips.length === 0 ? (
        <div className="chips-tab__empty">No chips configured. Click "Add" to create one.</div>
      ) : (
        <div className="flex-col-gap">
          {chips.map((chip) => {
            const deviceCount = getChipDeviceCount(chip.id);
            const fileName = fileNames.get(chip.id) || "";
            return (
              <div key={chip.id} className="chips-tab__card">
                <div className="chips-tab__card-header">
                  <div className="chips-tab__card-header-left">
                    <span className="chips-tab__card-id">Chip #{chip.id}</span>
                    {deviceCount > 0 && (
                      <span className="badge">
                        {deviceCount} device{deviceCount !== 1 ? "s" : ""}
                      </span>
                    )}
                  </div>
                  <div className="chips-tab__card-actions">
                    <OpenSourceButton source={fileName} kind="chip" label={`Open chip ${chip.id} source`}>
                      Open code ↗
                    </OpenSourceButton>
                    <button
                      type="button"
                      onClick={() => removeChip(chip.id)}
                      className="btn-delete"
                      title="Remove chip"
                    >
                      ✕
                    </button>
                  </div>
                </div>

                <div className="chips-tab__card-fields">
                  <label htmlFor={`chip-file-${chip.id}`} className="chips-tab__field-label">
                    File path:
                  </label>
                  <input
                    id={`chip-file-${chip.id}`}
                    type="text"
                    list={`chip-source-files-${chip.id}`}
                    value={fileName}
                    onChange={(event) => renameChipFile(chip.id, event.target.value)}
                    placeholder="e.g., main.ic10"
                    className="text-input"
                  />
                  <datalist id={`chip-source-files-${chip.id}`}>
                    {chipSourceFiles.map((file) => (
                      <option key={file} value={file} />
                    ))}
                  </datalist>
                </div>

                {deviceCount > 0 && (
                  <div className="chips-tab__assigned">
                    Assigned to:
                    {devices
                      .filter((d) => d instanceof Housing && d.chip?.id === chip.id)
                      .map((d) => (
                        <button
                          key={d.id}
                          type="button"
                          className="chips-tab__assigned-btn"
                          onClick={() => useEditorStore.getState().setSelectedNode(deviceIdToNodeId(d.id))}
                        >
                          {getDeviceDisplayName(d)} (ID: {d.id})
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
