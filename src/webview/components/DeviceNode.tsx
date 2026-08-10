import { Handle, type NodeProps, Position } from "@xyflow/react";
import { memo, useEffect, useState } from "react";
import { useEditorStore } from "../store";
import type { Device } from "../types";

const IMAGE_BASE_URL = "https://assets.ic10.dev";

// Port type colors
const PORT_COLORS: Record<string, string> = {
  "Power Input": "#f97316",
  "Power Output": "#f97316",
  "Power and Data Input": "#f97316",
  "Power and Data Output": "#f97316",
  "Data Input": "#3b82f6",
  "Data Output": "#3b82f6",
  "Landing Pad Input": "#3b82f6",
  "Pipe Input": "#22c55e",
  "Pipe Output": "#22c55e",
  "Pipe Input 2": "#22c55e",
  "Pipe Output 2": "#22c55e",
  "Pipe Waste": "#22c55e",
  "Pipe Liquid Input": "#06b6d4",
  "Pipe Liquid Output": "#06b6d4",
  "Pipe Liquid Input 2": "#06b6d4",
  "Pipe Liquid Output 2": "#06b6d4",
  "Pipe Liquid Waste": "#06b6d4",
  "Chute Input": "#a855f7",
  "Chute Input 2": "#a855f7",
  "Chute Output": "#a855f7",
  "Chute Output 2": "#a855f7",
  Connection: "#6b7280",
  default: "#6b7280",
};

function getPortColor(portType: string): string {
  return PORT_COLORS[portType] || PORT_COLORS.default;
}

interface DeviceNodeData {
  device: Device;
}

// Image cache
const imageCache = new Map<string, { loaded: boolean; error: boolean }>();

function DeviceNodeComponent({ data, selected }: NodeProps & { data: DeviceNodeData }) {
  const { device } = data;
  const getDeviceByPrefabName = useEditorStore((s) => s.getDeviceByPrefabName);
  const deviceData = getDeviceByPrefabName(device.PrefabName);
  const [imageState, setImageState] = useState<{ loaded: boolean; error: boolean }>(() => {
    const url = deviceData?.image ? `${IMAGE_BASE_URL}${deviceData.image}` : null;
    if (url && imageCache.has(url)) {
      return imageCache.get(url) ?? { loaded: false, error: false };
    }
    return { loaded: false, error: false };
  });

  const imageUrl = deviceData?.image ? `${IMAGE_BASE_URL}${deviceData.image}` : null;
  const title = deviceData?.Title || device.PrefabName;
  const hasChip = deviceData?.hasChip || device.chip !== undefined;

  // Preload image
  useEffect(() => {
    if (!imageUrl || imageState.loaded || imageState.error) return;

    const img = new Image();
    img.onload = () => {
      setImageState({ loaded: true, error: false });
      imageCache.set(imageUrl, { loaded: true, error: false });
    };
    img.onerror = () => {
      setImageState({ loaded: false, error: true });
      imageCache.set(imageUrl, { loaded: false, error: true });
    };
    img.src = imageUrl;
  }, [imageUrl, imageState.loaded, imageState.error]);

  return (
    <div
      style={{
        padding: "6px",
        borderRadius: "6px",
        border: `2px solid ${selected ? "var(--vscode-focusBorder)" : "var(--vscode-widget-border)"}`,
        backgroundColor: "var(--vscode-editorWidget-background)",
        minWidth: "90px",
        maxWidth: "120px",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        cursor: "grab",
        transition: "border-color 0.15s, box-shadow 0.15s",
        boxShadow: selected ? "0 0 8px rgba(0, 0, 0, 0.3)" : "none",
        position: "relative",
      }}
    >
      {/* Port handles - left side (inputs) */}
      {device.ports
        .filter((p) => p.port.includes("Input") || p.port === "default")
        .map((port, index) => (
          <Handle
            key={`left-${port.port}-${index}`}
            type="target"
            position={Position.Left}
            id={`port-${port.port}-${index}`}
            style={{
              width: "10px",
              height: "10px",
              backgroundColor: getPortColor(port.port),
              border: "2px solid var(--vscode-editorWidget-background)",
              top: `${30 + index * 15}%`,
            }}
            title={port.port}
          />
        ))}

      {/* Port handles - right side (outputs) */}
      {device.ports
        .filter((p) => p.port.includes("Output"))
        .map((port, index) => (
          <Handle
            key={`right-${port.port}-${index}`}
            type="source"
            position={Position.Right}
            id={`port-${port.port}-${index}`}
            style={{
              width: "10px",
              height: "10px",
              backgroundColor: getPortColor(port.port),
              border: "2px solid var(--vscode-editorWidget-background)",
              top: `${30 + index * 15}%`,
            }}
            title={port.port}
          />
        ))}

      {/* Port handles - bottom (connections) */}
      {device.ports
        .filter((p) => p.port === "Connection")
        .map((port, index) => (
          <Handle
            key={`bottom-${port.port}-${index}`}
            type="source"
            position={Position.Bottom}
            id={`port-${port.port}-${index}`}
            style={{
              width: "10px",
              height: "10px",
              backgroundColor: getPortColor(port.port),
              border: "2px solid var(--vscode-editorWidget-background)",
              left: `${50 + index * 20}%`,
            }}
            title={port.port}
          />
        ))}

      {/* Device image */}
      {imageUrl && !imageState.error ? (
        <div
          style={{
            width: "48px",
            height: "48px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: "var(--vscode-editor-background)",
            borderRadius: "4px",
            overflow: "hidden",
          }}
        >
          {imageState.loaded ? (
            <img
              src={imageUrl}
              alt={title}
              style={{
                width: "100%",
                height: "100%",
                objectFit: "contain",
              }}
            />
          ) : (
            <div
              style={{
                width: "24px",
                height: "24px",
                border: "2px solid var(--vscode-widget-border)",
                borderTopColor: "var(--vscode-focusBorder)",
                borderRadius: "50%",
                animation: "spin 1s linear infinite",
              }}
            />
          )}
        </div>
      ) : (
        <div
          style={{
            width: "48px",
            height: "48px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: "var(--vscode-editor-background)",
            borderRadius: "4px",
            fontSize: "10px",
            color: "var(--vscode-descriptionForeground)",
            padding: "4px",
            textAlign: "center",
            wordBreak: "break-word",
          }}
        >
          {device.PrefabName.slice(0, 12)}
        </div>
      )}

      {/* Device name */}
      <div
        style={{
          marginTop: "4px",
          fontSize: "11px",
          color: "var(--vscode-foreground)",
          textAlign: "center",
          maxWidth: "100%",
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
          lineHeight: "1.2",
        }}
        title={title}
      >
        {title}
      </div>

      {/* Device info */}
      <div
        style={{
          display: "flex",
          gap: "4px",
          marginTop: "2px",
          fontSize: "9px",
          color: "var(--vscode-descriptionForeground)",
        }}
      >
        <span>ID:{device.id}</span>
        {hasChip && <span style={{ color: "var(--vscode-terminal-ansiGreen)" }}>CHIP</span>}
      </div>

      {/* Port type indicator */}
      {device.ports.length > 0 && (
        <div
          style={{
            position: "absolute",
            bottom: "2px",
            left: "2px",
            right: "2px",
            display: "flex",
            justifyContent: "center",
            gap: "2px",
            flexWrap: "wrap",
          }}
        >
          {[...new Set(device.ports.map((p) => p.port))].slice(0, 3).map((portType) => (
            <div
              key={portType}
              style={{
                width: "6px",
                height: "6px",
                borderRadius: "50%",
                backgroundColor: getPortColor(portType),
              }}
              title={portType}
            />
          ))}
        </div>
      )}

      {/* Network indicator */}
      {device.ports.some((p) => p.network) && (
        <div
          style={{
            position: "absolute",
            top: "4px",
            right: "4px",
            width: "6px",
            height: "6px",
            borderRadius: "50%",
            backgroundColor: "var(--vscode-terminal-ansiGreen)",
          }}
          title={`Connected to: ${[...new Set(device.ports.filter((p) => p.network).map((p) => p.network))].join(", ")}`}
        />
      )}
    </div>
  );
}

export const DeviceNode = memo(DeviceNodeComponent);
