import { BaseEdge, type EdgeProps, getSmoothStepPath } from "@xyflow/react";
import { memo, useMemo } from "react";

import { NETWORK_COLORS, NETWORK_LABELS } from "../constants";
import { useEditorStore } from "../store";

interface NetworkEdgeData {
  networkId: string;
  sourcePort?: string;
  targetPort?: string;
}

function NetworkEdgeComponent({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  selected,
  style,
}: EdgeProps) {
  const networkId = (data as unknown as NetworkEdgeData)?.networkId;
  const network = useEditorStore((s) => s.builder.Networks.get(networkId || ""));

  const networkType = network?.type || "data";
  const color = NETWORK_COLORS[networkType] || NETWORK_COLORS.data;
  const label = NETWORK_LABELS[networkType] || networkType;

  const [edgePath, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    borderRadius: 10,
  });

  // Glow background layer
  const glowStyle = useMemo(
    () => ({
      stroke: color,
      strokeWidth: selected ? 8 : 6,
      opacity: selected ? 0.3 : 0.15,
      fill: "none",
      transition: "stroke-width 0.15s, opacity 0.15s",
    }),
    [color, selected],
  );

  // Main edge style
  const edgeStyle = useMemo(
    () => ({
      stroke: color,
      strokeWidth: selected ? 2.5 : 2,
      opacity: selected ? 1 : 0.85,
      filter: selected ? `drop-shadow(0 0 6px ${color})` : "none",
      transition: "stroke-width 0.15s, opacity 0.15s",
      ...style,
    }),
    [color, selected, style],
  );

  // Animated dash pattern for flow effect
  const dashStyle = useMemo(
    () => ({
      stroke: color,
      strokeWidth: 1,
      strokeDasharray: "6 4",
      opacity: 0.4,
      fill: "none",
      animation: "dash-flow 1s linear infinite",
    }),
    [color],
  );

  return (
    <>
      {/* Glow background */}
      <path d={edgePath} style={glowStyle} />
      {/* Animated dash layer */}
      <path d={edgePath} style={dashStyle} />
      {/* Main edge */}
      <BaseEdge id={id} path={edgePath} style={edgeStyle} />
      {/* Network label */}
      {selected && (
        <foreignObject
          x={labelX - 32}
          y={labelY - 11}
          width={64}
          height={22}
          requiredExtensions="http://www.w3.org/1999/xhtml"
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: "100%",
              height: "100%",
              backgroundColor: color,
              color: "#fff",
              fontSize: "9px",
              fontWeight: 600,
              borderRadius: "4px",
              padding: "0 5px",
              whiteSpace: "nowrap",
              boxShadow: `0 1px 4px ${color}40`,
            }}
          >
            {network?.id || label}
          </div>
        </foreignObject>
      )}
    </>
  );
}

export const NetworkEdge = memo(NetworkEdgeComponent);
