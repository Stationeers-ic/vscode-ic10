import { BaseEdge, type EdgeProps, getSmoothStepPath } from "@xyflow/react";
import { memo, useMemo } from "react";
import { NETWORK_COLORS, NETWORK_LABELS } from "../constants";
import { useEditorStore } from "../store";

interface NetworkEdgeData {
  networkId: string;
  sourcePort?: string;
  targetPort?: string;
}

function NetworkEdgeComponent({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data, selected, style }: EdgeProps) {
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
    borderRadius: 8,
  });

  const edgeStyle = useMemo(
    () => ({
      stroke: color,
      strokeWidth: selected ? 3 : 2,
      opacity: selected ? 1 : 0.7,
      filter: selected ? `drop-shadow(0 0 4px ${color})` : "none",
      transition: "stroke-width 0.15s, opacity 0.15s",
      ...style,
    }),
    [color, selected, style],
  );

  return (
    <>
      <BaseEdge id={id} path={edgePath} style={edgeStyle} />
      {/* Network label */}
      {selected && (
        <foreignObject
          x={labelX - 30}
          y={labelY - 10}
          width={60}
          height={20}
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
              borderRadius: "3px",
              padding: "0 4px",
              whiteSpace: "nowrap",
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
