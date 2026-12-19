import { DevicePorts } from "@stationeers-ic/ic10";

import { useEditorStore } from "../store";
import "./PropertyEditor.css";

interface PortsTabProps {
  device: import("@stationeers-ic/ic10").Device;
  fixedPorts: string[];
  portNetworkMap: Map<string, string>;
  builder: import("@stationeers-ic/ic10").Builer;
}

export function PortsTab({ device, fixedPorts, portNetworkMap, builder }: PortsTabProps) {
  const setPortNetwork = useEditorStore((s) => s.setPortNetwork);
  const allNetworks = Array.from(builder.Networks.values());

  if (fixedPorts.length === 0) {
    return <div className="tab-content__empty">No ports for this device type</div>;
  }

  return (
    <div className="tab-content">
      <div className="tab-content__hint">Select a compatible network, or disconnect only this port.</div>

      {fixedPorts.map((portName) => {
        const currentNetwork = portNetworkMap.get(portName) || "";
        const networkType = DevicePorts.getPortTypes(portName as any);

        return (
          <div key={portName} className="prop-card">
            <div className="prop-card__header">
              <span className="prop-card__name">{portName}</span>
              {currentNetwork && <span className="prop-card__badge">{currentNetwork}</span>}
            </div>

            <select
              value={currentNetwork}
              onChange={(event) => setPortNetwork(device.id, portName, event.target.value || null)}
              className="select-input"
            >
              <option value="">Not connected</option>
              {allNetworks
                .filter((network) => network.type === networkType)
                .map((network) => (
                  <option key={network.id} value={network.id}>
                    {network.id} ({network.type})
                  </option>
                ))}
            </select>
          </div>
        );
      })}
    </div>
  );
}
