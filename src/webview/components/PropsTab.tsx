import type { Device, DeviceType } from "@stationeers-ic/ic10";
import { useCallback, useMemo, useState } from "react";

import { orderProperties, propertyHasData } from "../logic/prop-order";
import { useEditorStore } from "../store";
import "./PropertyEditor.css";

interface PropsTabProps {
  device: Device;
  rawData: DeviceType | undefined;
  currentProps: Map<string, number>;
  pinnedProps?: string[];
  onTogglePin?: (propertyName: string) => void;
}

function PinIcon({ filled }: { filled: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="13"
      height="13"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 17v5" />
      <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1z" />
    </svg>
  );
}

export function PropsTab({ device, rawData, currentProps, pinnedProps = [], onTogglePin }: PropsTabProps) {
  const setDeviceProperty = useEditorStore((state) => state.setDeviceProperty);
  const [query, setQuery] = useState("");

  const handlePropChange = useCallback(
    (propName: string, value: number) => {
      setDeviceProperty(device.id, propName, value);
    },
    [device, setDeviceProperty],
  );

  const ordered = useMemo(() => {
    if (!rawData?.logics) return { pinned: [], populated: [], unpopulated: [] };
    const normalizedQuery = query.trim().toLowerCase();
    const filtered = rawData.logics.filter((logic) => logic.name.toLowerCase().includes(normalizedQuery));
    return orderProperties(filtered, {
      pinned: pinnedProps,
      hasData: (name) => propertyHasData(currentProps, name),
    });
  }, [rawData?.logics, query, pinnedProps, currentProps]);

  if (!rawData?.logics || rawData.logics.length === 0) {
    return <div className="tab-content__empty">No properties available for this device</div>;
  }

  const renderPropCard = (logic: { name: string; permissions: string[] }) => {
    const currentValue = currentProps.get(logic.name) ?? 0;
    const canWrite = logic.permissions.includes("Write");
    const isPinned = pinnedProps.includes(logic.name);
    const pinLabel = isPinned ? "Unpin property" : "Pin property";

    return (
      <div key={logic.name} className="prop-card">
        <div className="prop-card__header">
          <div className="prop-card__title">
            <button
              type="button"
              className={`prop-card__pin-btn${isPinned ? " prop-card__pin-btn--active" : ""}`}
              aria-label={`${pinLabel}: ${logic.name}`}
              aria-pressed={isPinned}
              title={pinLabel}
              onClick={() => onTogglePin?.(logic.name)}
            >
              <PinIcon filled={isPinned} />
            </button>
            <span className="prop-card__name">{logic.name}</span>
          </div>
          <span className="prop-card__meta">
            {logic.permissions.join(", ")} in IC10{canWrite ? "" : "; initial only"}
          </span>
        </div>
        <input
          type="number"
          value={currentValue}
          onChange={(event) => handlePropChange(logic.name, Number.parseFloat(event.target.value) || 0)}
          className="prop-card__number-input"
        />
      </div>
    );
  };

  const unpinnedLogics = [...ordered.populated, ...ordered.unpopulated];

  return (
    <div className="tab-content">
      <div className="tab-content__hint">
        Initial values can be set for every property. Read-only permissions still apply to IC10 instructions.
      </div>
      <input
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Filter properties, e.g. Pressure or RatioOxygen"
        className="text-input"
        aria-label="Filter properties"
      />

      {ordered.pinned.length > 0 && (
        <div className="prop-section">
          <div className="prop-section__header">Pinned</div>
          {ordered.pinned.map(renderPropCard)}
        </div>
      )}
      {unpinnedLogics.map(renderPropCard)}
    </div>
  );
}
