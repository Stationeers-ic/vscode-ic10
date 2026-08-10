import { memo, useMemo } from "react";
import { BaseEdge, getBezierPath, type EdgeProps } from "@xyflow/react";
import { useEditorStore } from "../store";

const NETWORK_COLORS: Record<string, string> = {
  data: "#3b82f6",
  power: "#f97316",
  pipe: "#22c55e",
  pipeLiquid: "#06b6d4",
  chute: "#a855f7",
};

const NETWORK_LABELS: Record<string, string> = {
  data: "Data",
  power: "Power",
  pipe: "Pipe",
  pipeLiquid: "Liquid",
  chute: "Chute",
};

interface NetworkEdgeData {
  networkId: string;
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
  const networkId = (data as NetworkEdgeData)?.networkId;
  const network = useEditorStore((s) => s.getNetworkById(networkId));

  const networkType = network?.type || "data";
  const color = NETWORK_COLORS[networkType] || NETWORK_COLORS.data;
  const label = NETWORK_LABELS[networkType] || networkType;

  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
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
