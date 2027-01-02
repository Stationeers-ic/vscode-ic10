import type { Builer, Housing } from "@stationeers-ic/ic10";
import { useCallback, useMemo } from "react";

import { useEditorStore } from "../store";
import type { PinAliasesByPin } from "../types";
import "./PropertyEditor.css";

interface PinsTabProps {
  housing: Housing;
  builder: Builer;
  pinAliases?: PinAliasesByPin;
}

export function PinsTab({ housing, builder, pinAliases }: PinsTabProps) {
  const connectPin = useEditorStore((s) => s.connectPin);

  // Find devices on the same data network as the housing
  const availableDevices = useMemo(() => {
    // Collect housing's data network IDs
    const housingDataNetworks = new Set<string>();
    for (const entry of housing.ports) {
      if (entry.network.type === "data") {
        housingDataNetworks.add(entry.network.id);
      }
    }

    if (housingDataNetworks.size === 0) return [];

    // Find all devices on those data networks (excluding the housing itself)
    const devices: Array<{ id: number; name: string; prefabName: string }> = [];
    for (const device of builder.Devices.values()) {
      if (device.id === housing.id) continue;
      for (const entry of device.ports) {
        if (housingDataNetworks.has(entry.network.id)) {
          devices.push({
            id: device.id,
            name: device.name.toString(),
            prefabName: device.rawData.PrefabName,
          });
          break; // only add once per device
        }
      }
    }

    return devices;
  }, [housing, builder]);

  const handlePinChange = useCallback(
    (pinNumber: number, deviceIdStr: string) => {
      const deviceId = deviceIdStr === "" ? null : Number.parseInt(deviceIdStr, 10);
      connectPin(housing.id, pinNumber, deviceId);
    },
    [housing.id, connectPin],
  );

  const pinCount = housing.pin_count;

  if (pinCount === 0) {
    return <div className="tab-content__empty">This device has no pins</div>;
  }

  // Build current pin assignments map
  const pinDeviceMap = new Map<number, number>();
  for (const [pinNum, device] of housing.connectedDevices) {
    pinDeviceMap.set(pinNum, device.id);
  }

  return (
    <div className="tab-content">
      <div className="tab-content__hint">
        Connect devices to the housing chip pins. Devices must be on the same data network.
      </div>

      {Array.from({ length: pinCount }, (_, i) => i).map((pinNumber) => {
        const pinKey = `d${pinNumber}`;
        const aliases = pinAliases?.[pinKey];
        const currentDeviceId = pinDeviceMap.get(pinNumber);
        const currentDevice = currentDeviceId !== undefined ? builder.Devices.get(currentDeviceId) : undefined;

        return (
          <div key={pinKey} className="prop-card">
            <div className="prop-card__header">
              <span className="prop-card__name">
                {pinKey}
                {aliases && aliases.length > 0 && (
                  <span className="prop-card__pin-aliases" title={`Pin alias: ${aliases.join(", ")}`}>
                    {aliases.join(", ")}
                  </span>
                )}
              </span>
              {currentDevice && <span className="prop-card__badge">{currentDevice.name.toString()}</span>}
            </div>

            <select
              value={currentDeviceId ?? ""}
              onChange={(e) => handlePinChange(pinNumber, e.target.value)}
              className="select-input"
            >
              <option value="">Not connected</option>
              {availableDevices.map((dev) => (
                <option key={dev.id} value={dev.id}>
                  {dev.name} (ID: {dev.id})
                </option>
              ))}
            </select>
          </div>
        );
      })}
    </div>
  );
}
