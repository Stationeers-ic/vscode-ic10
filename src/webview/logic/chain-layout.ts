import type { Builer } from "@stationeers-ic/ic10";
import type { Edge } from "@xyflow/react";

import type { ConnectionOrderEntry, ConnectionRecord } from "../meta";
import { resolvePortName, selectChainEdgePorts } from "./port-selection";

export function migrateLegacyConnections(builder: Builer, connectionOrder: ConnectionOrderEntry): ConnectionRecord[] {
  const connections: ConnectionRecord[] = [];
  const data = builder.toData();

  for (const [networkId, network] of builder.Networks) {
    const order = connectionOrder[networkId] || {};
    const deviceIds = [...network.devices].map((device) => device.id).sort((a, b) => (order[a] ?? a) - (order[b] ?? b));

    for (let i = 0; i < deviceIds.length - 1; i++) {
      const sourceDeviceId = deviceIds[i];
      const targetDeviceId = deviceIds[i + 1];
      const sourceData = data.devices.find((device) => device.id === sourceDeviceId);
      const targetData = data.devices.find((device) => device.id === targetDeviceId);
      if (!sourceData || !targetData) continue;

      const ports = selectChainEdgePorts(sourceData.ports || [], targetData.ports || [], networkId);
      if (!ports) continue;
      connections.push({
        networkId,
        source: {
          deviceId: sourceDeviceId,
          port: resolvePortName(ports.sourcePort, sourceDeviceId, builder),
        },
        target: {
          deviceId: targetDeviceId,
          port: resolvePortName(ports.targetPort, targetDeviceId, builder),
        },
      });
    }
  }

  return connections;
}

export function buildNetworkEdges(builder: Builer, connections: ConnectionRecord[]): Edge[] {
  return connections.flatMap((connection, index) => {
    if (!builder.Networks.has(connection.networkId)) return [];
    if (!builder.Devices.has(connection.source.deviceId) || !builder.Devices.has(connection.target.deviceId)) return [];

    const sourcePort = resolvePortName(connection.source.port, connection.source.deviceId, builder);
    const targetPort = resolvePortName(connection.target.port, connection.target.deviceId, builder);
    return [
      {
        id: `edge-${connection.networkId}-${index}`,
        source: `device-${connection.source.deviceId}`,
        target: `device-${connection.target.deviceId}`,
        sourceHandle: sourcePort,
        targetHandle: targetPort,
        type: "network",
        data: {
          networkId: connection.networkId,
          sourcePort,
          targetPort,
          sourceDeviceId: connection.source.deviceId,
          targetDeviceId: connection.target.deviceId,
        },
      },
    ];
  });
}
