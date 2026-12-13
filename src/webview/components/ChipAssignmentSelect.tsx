import { useEditorStore } from "../store";

interface ChipAssignmentSelectProps {
  deviceId: number;
  currentChipId?: number;
  id?: string;
  emptyLabel?: string;
  ariaLabel?: string;
}

export function ChipAssignmentSelect({
  deviceId,
  currentChipId,
  id,
  emptyLabel = "No chip",
  ariaLabel = "Assigned chip",
}: ChipAssignmentSelectProps) {
  const builder = useEditorStore((state) => state.builder);
  const fileNames = useEditorStore((state) => state.fileNames);
  const chipSourceFiles = useEditorStore((state) => state.chipSourceFiles);
  const assignChip = useEditorStore((state) => state.assignChip);
  const assignChipFile = useEditorStore((state) => state.assignChipFile);

  const availableChips = Array.from(builder.Chips.values()).filter(
    (chip) => chip.housing === undefined || chip.housing.id === deviceId,
  );

  return (
    <select
      id={id}
      value={currentChipId === undefined ? "" : `chip:${currentChipId}`}
      onChange={(event) => {
        const value = event.target.value;
        if (!value) assignChip(deviceId, null);
        else if (value.startsWith("chip:")) assignChip(deviceId, Number(value.slice(5)));
        else if (value.startsWith("file:")) assignChipFile(deviceId, value.slice(5));
      }}
      className="select-input"
      aria-label={ariaLabel}
    >
      <option value="">{emptyLabel}</option>
      <optgroup label="Existing chips">
        {availableChips.map((chip) => (
          <option key={chip.id} value={`chip:${chip.id}`}>
            Chip #{chip.id} — {fileNames.get(chip.id) || `chip${chip.id}.ic10`}
          </option>
        ))}
      </optgroup>
      <optgroup label="Workspace .ic/.ic10 files">
        {chipSourceFiles.map((file) => (
          <option key={file} value={`file:${file}`}>
            {file}
          </option>
        ))}
      </optgroup>
    </select>
  );
}
