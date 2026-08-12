import type { Builer } from "@stationeers-ic/ic10";
import type { Edge } from "@xyflow/react";
import type { ConnectionOrderEntry } from "../meta";
import { resolvePortName, selectChainEdgePorts } from "./port-selection";

/**
 * Build chain edges from the current builder state.
 * Each network's devices are sorted by connectionOrder (oldest first),
 * and edges connect consecutive pairs: [0]→[1], [1]→[2], ...
 *
 * Produces N-1 edges per network (linear), not O(N²).
 */
export function buildChainEdges(builder: Builer, connectionOrder: ConnectionOrderEntry): Edge[] {
  const edges: Edge[] = [];
  const data = builder.toData();

  for (const [networkId, network] of builder.Networks) {
    const deviceIds = [...network.devices].map((d) => d.id);
    if (deviceIds.length < 2) continue;

    // Sort by connectionOrder timestamp (oldest first), fallback to device ID
    const order = connectionOrder[networkId] || {};
    const sortedIds = [...deviceIds].sort((a, b) => (order[a] ?? a) - (order[b] ?? b));

    // Create edges between consecutive pairs
    for (let i = 0; i < sortedIds.length - 1; i++) {
      const srcId = sortedIds[i];
      const tgtId = sortedIds[i + 1];

      const srcData = data.devices.find((d) => d.id === srcId);
      const tgtData = data.devices.find((d) => d.id === tgtId);
      if (!srcData || !tgtData) continue;

      const ports = selectChainEdgePorts(srcData.ports || [], tgtData.ports || [], networkId);
      if (!ports) continue;

      const sourcePort = resolvePortName(ports.sourcePort, srcId, builder);
      const targetPort = resolvePortName(ports.targetPort, tgtId, builder);

      edges.push({
        id: `edge-chain-${networkId}-${srcId}-${tgtId}`,
        source: `device-${srcId}`,
        target: `device-${tgtId}`,
        sourceHandle: sourcePort,
        targetHandle: targetPort,
        type: "network",
        data: {
          networkId,
          sourcePort,
          targetPort,
          sourceDeviceId: srcId,
          targetDeviceId: tgtId,
        },
      });
    }
  }

  return edges;
}
