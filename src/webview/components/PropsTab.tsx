import { useCallback } from "react";
import { useEditorStore } from "../store";
import "./PropertyEditor.css";

interface PropsTabProps {
  device: import("@stationeers-ic/ic10").Device;
  rawData: import("@stationeers-ic/ic10").DeviceType | undefined;
  currentProps: Map<string, number>;
}

export function PropsTab({ device, rawData, currentProps }: PropsTabProps) {
  const version = useEditorStore((st) => st.version);

  const handlePropChange = useCallback(
    (propName: string, value: number) => {
      if (device.props) {
        device.props.forceWrite(propName, value);
        useEditorStore.setState({ version: version + 1 });
      }
    },
    [device, version],
  );

  if (!rawData?.logics || rawData.logics.length === 0) {
    return <div className="tab-content__empty">No properties available for this device</div>;
  }

  return (
    <div className="tab-content">
      <div className="tab-content__hint">Device properties are fixed. Set initial values for writable properties.</div>

      {rawData.logics.map((logic) => {
        const currentValue = currentProps.get(logic.name) ?? 0;
        const canWrite = logic.permissions.includes("Write");

        return (
          <div key={logic.name} className={`prop-card${canWrite ? "" : " prop-card--readonly"}`}>
            <div className="prop-card__header">
              <span className="prop-card__name">{logic.name}</span>
              <span className="prop-card__meta">{logic.permissions.join(", ")}</span>
            </div>
            <input
              type="number"
              value={currentValue}
              disabled={!canWrite}
              onChange={(e) => handlePropChange(logic.name, Number.parseFloat(e.target.value) || 0)}
              className="prop-card__number-input"
            />
          </div>
        );
      })}
    </div>
  );
}
