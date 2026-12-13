import { useCallback, useState } from "react";
import { useEditorStore } from "../store";
import "./PropertyEditor.css";

interface PropsTabProps {
  device: import("@stationeers-ic/ic10").Device;
  rawData: import("@stationeers-ic/ic10").DeviceType | undefined;
  currentProps: Map<string, number>;
}

export function PropsTab({ device, rawData, currentProps }: PropsTabProps) {
  const setError = useEditorStore((state) => state.setError);
  const [query, setQuery] = useState("");

  const handlePropChange = useCallback(
    (propName: string, value: number) => {
      try {
        device.props?.forceWrite(propName, value);
        useEditorStore.setState((state) => ({
          version: state.version + 1,
          dirtyRevision: state.dirtyRevision + 1,
          error: null,
        }));
      } catch (error) {
        setError(`Could not update ${propName}: ${error instanceof Error ? error.message : String(error)}`);
      }
    },
    [device, setError],
  );

  if (!rawData?.logics || rawData.logics.length === 0) {
    return <div className="tab-content__empty">No properties available for this device</div>;
  }

  const logics = rawData.logics.filter((logic) => logic.name.toLowerCase().includes(query.trim().toLowerCase()));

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

      {logics.map((logic) => {
        const currentValue = currentProps.get(logic.name) ?? 0;
        const canWrite = logic.permissions.includes("Write");

        return (
          <div key={logic.name} className="prop-card">
            <div className="prop-card__header">
              <span className="prop-card__name">{logic.name}</span>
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
      })}
    </div>
  );
}
