import { ITEMS } from "@stationeers-ic/ic10";

import { useEditorStore } from "../store";
import { ChipAssignmentSelect } from "./ChipAssignmentSelect";
import { OpenSourceButton } from "./OpenSourceButton";
import "./PropertyEditor.css";

interface SlotsTabProps {
  device: import("@stationeers-ic/ic10").Device;
  rawData: import("@stationeers-ic/ic10").DeviceType | undefined;
  currentSlots: Map<number, { item: string; count: number; chipId?: number }>;
}

function normalizeSlotType(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function SlotsTab({ device, rawData, currentSlots }: SlotsTabProps) {
  const setSlotItem = useEditorStore((state) => state.setSlotItem);
  const fileNames = useEditorStore((state) => state.fileNames);

  if (!rawData?.slots || rawData.slots.length === 0) {
    return <div className="tab-content__empty">No slots available for this device</div>;
  }

  return (
    <div className="tab-content">
      <div className="tab-content__hint">Select initial items for the available slots.</div>

      {rawData.slots.map((slotDef) => {
        const currentSlot = currentSlots.get(slotDef.SlotIndex);
        const isChipSlot = slotDef.SlotType === "Programmable Chip";
        const currentChipId = currentSlot?.chipId;
        const compatibleItems = ITEMS.filter((item) =>
          item.tags.some((tag) => normalizeSlotType(tag) === normalizeSlotType(slotDef.SlotType)),
        );

        return (
          <div key={`slot-${slotDef.SlotIndex}`} className="prop-card">
            <div className="prop-card__header">
              <div>
                <span className="prop-card__name">{slotDef.SlotName}</span>
                <span className="prop-card__meta" style={{ marginLeft: "6px" }}>
                  Index: {slotDef.SlotIndex}
                </span>
              </div>
              <span className="prop-card__meta">{slotDef.SlotType}</span>
            </div>

            {isChipSlot ? (
              <div className="slot-card__chip-source">
                <ChipAssignmentSelect
                  deviceId={device.id}
                  currentChipId={currentChipId}
                  emptyLabel="Empty"
                  ariaLabel={`Chip for slot ${slotDef.SlotIndex}`}
                />
                <OpenSourceButton
                  source={currentChipId === undefined ? undefined : fileNames.get(currentChipId)}
                  kind="chip"
                  label={`Open chip source for slot ${slotDef.SlotIndex}`}
                />
              </div>
            ) : (
              <>
                <select
                  value={currentSlot?.item ?? ""}
                  onChange={(event) => setSlotItem(device.id, slotDef.SlotIndex, event.target.value || null)}
                  className="select-input"
                  aria-label={`Item for slot ${slotDef.SlotIndex}`}
                >
                  <option value="">Empty</option>
                  {compatibleItems.map((item) => (
                    <option key={item.PrefabName} value={item.PrefabName}>
                      {item.Title}
                    </option>
                  ))}
                </select>
                {currentSlot &&
                  ITEMS.find((item) => item.PrefabName === currentSlot.item)?.tags.includes("Stackable") && (
                    <input
                      type="number"
                      min={1}
                      value={currentSlot.count}
                      onChange={(event) =>
                        setSlotItem(
                          device.id,
                          slotDef.SlotIndex,
                          currentSlot.item,
                          Math.max(1, Number.parseInt(event.target.value, 10) || 1),
                        )
                      }
                      className="prop-card__number-input"
                      aria-label={`Amount for slot ${slotDef.SlotIndex}`}
                    />
                  )}
              </>
            )}
            <div className="slot-card__info">
              Current: {currentChipId !== undefined ? `Chip #${currentChipId}` : (currentSlot?.item ?? "Empty")}
            </div>
          </div>
        );
      })}
    </div>
  );
}
