import "./PropertyEditor.css";

interface SlotsTabProps {
  rawData: import("@stationeers-ic/ic10").DeviceType | undefined;
  currentSlots: Map<number, { item: string; count: number }>;
}

export function SlotsTab({ rawData, currentSlots }: SlotsTabProps) {
  if (!rawData?.slots || rawData.slots.length === 0) {
    return <div className="tab-content__empty">No slots available for this device</div>;
  }

  return (
    <div className="tab-content">
      <div className="tab-content__hint">Equipment slots are fixed. Select items to place in them.</div>

      {rawData.slots.map((slotDef) => {
        const currentSlot = currentSlots.get(slotDef.SlotIndex);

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
            <div className="slot-card__info">
              Current: {currentSlot ? `${currentSlot.item} x${currentSlot.count}` : "Empty"}
            </div>
            <div className="slot-card__info">Logic: {slotDef.logic.join(", ")}</div>
          </div>
        );
      })}
    </div>
  );
}
