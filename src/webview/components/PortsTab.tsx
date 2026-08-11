import { Builer } from "@stationeers-ic/ic10";
import { useCallback } from "react";
import { useEditorStore } from "../store";
import "./PropertyEditor.css";

interface PortsTabProps {
  device: import("@stationeers-ic/ic10").Device;
  fixedPorts: string[];
  portNetworkMap: Map<string, string>;
  builder: import("@stationeers-ic/ic10").Builer;
  version: number;
}

export function PortsTab({ device, fixedPorts, portNetworkMap, builder, version }: PortsTabProps) {
  const allNetworks = Array.from(builder.Networks.values());

  const handlePortChange = useCallback(
    (portName: string, newNetworkId: string) => {
      const data = builder.toData();
      const deviceData = data.devices.find((d) => d.id === device.id);
      if (!deviceData) return;

      if (newNetworkId === "") {
        deviceData.ports = (deviceData.ports || []).filter((p) => p.port !== portName);
      } else {
        const existing = (deviceData.ports || []).find((p) => p.port === portName);
        if (existing) {
          existing.network = newNetworkId;
        } else {
          deviceData.ports = deviceData.ports || [];
          deviceData.ports.push({ port: portName, network: newNetworkId });
        }
      }

      const newBuilder = Builer.from(JSON.stringify(data));
      useEditorStore.setState({ builder: newBuilder, version: version + 1 });
    },
    [device.id, builder, version],
  );

  if (fixedPorts.length === 0) {
    return <div className="tab-content__empty">No ports for this device type</div>;
  }

  return (
    <div className="tab-content">
      <div className="tab-content__hint">Ports are fixed for this device type. Connect them to networks.</div>

      {fixedPorts.map((portName) => {
        const currentNetwork = portNetworkMap.get(portName) || "";

        return (
          <div key={portName} className="prop-card">
            <div className="prop-card__header">
              <span className="prop-card__name">{portName}</span>
              {currentNetwork && <span className="prop-card__badge">{currentNetwork}</span>}
            </div>

            <select
              value={currentNetwork}
              onChange={(e) => handlePortChange(portName, e.target.value)}
              className="select-input"
            >
              <option value="">Not connected</option>
              {allNetworks.map((net) => (
                <option key={net.id} value={net.id}>
                  {net.id} ({net.type})
                </option>
              ))}
            </select>
          </div>
        );
      })}
    </div>
  );
}
