import { memo, useState, useCallback } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { useEditorStore } from "../store";
import type { Device } from "../types";

const IMAGE_BASE_URL = "https://assets.ic10.dev";

interface DeviceNodeData {
  device: Device;
}

function DeviceNodeComponent({ data, selected }: NodeProps & { data: DeviceNodeData }) {
  const { device } = data;
  const getDeviceByPrefabName = useEditorStore((s) => s.getDeviceByPrefabName);
  const deviceData = getDeviceByPrefabName(device.PrefabName);
  const [imageError, setImageError] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);

  const imageUrl = deviceData?.image ? `${IMAGE_BASE_URL}${deviceData.image}` : null;
  const title = deviceData?.Title || device.PrefabName;
  const hasChip = deviceData?.hasChip || device.chip !== undefined;
  const deviceConnectCount = deviceData?.deviceConnectCount || 0;

  const handleImageError = useCallback(() => {
    setImageError(true);
  }, []);

  const handleImageLoad = useCallback(() => {
    setImageLoaded(true);
  }, []);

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
      }}
    >
      {/* Handles for connections */}
      {deviceConnectCount >= 1 && (
        <>
          <Handle
            type="target"
            position={Position.Top}
            style={{
              width: "8px",
              height: "8px",
              backgroundColor: "var(--vscode-focusBorder)",
              border: "1px solid var(--vscode-editorWidget-background)",
            }}
          />
          <Handle
            type="source"
            position={Position.Bottom}
            style={{
              width: "8px",
              height: "8px",
              backgroundColor: "var(--vscode-focusBorder)",
              border: "1px solid var(--vscode-editorWidget-background)",
            }}
          />
        </>
      )}
      {deviceConnectCount >= 2 && (
        <>
          <Handle
            type="target"
            position={Position.Left}
            id="left"
            style={{
              width: "8px",
              height: "8px",
              backgroundColor: "var(--vscode-focusBorder)",
              border: "1px solid var(--vscode-editorWidget-background)",
            }}
          />
          <Handle
            type="source"
            position={Position.Right}
            id="right"
            style={{
              width: "8px",
              height: "8px",
              backgroundColor: "var(--vscode-focusBorder)",
              border: "1px solid var(--vscode-editorWidget-background)",
            }}
          />
        </>
      )}

      {/* Device image */}
      {imageUrl && !imageError ? (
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
          <img
            src={imageUrl}
            alt={title}
            style={{
              width: imageLoaded ? "100%" : "0",
              height: imageLoaded ? "100%" : "0",
              objectFit: "contain",
              opacity: imageLoaded ? 1 : 0,
              transition: "opacity 0.2s",
            }}
            onError={handleImageError}
            onLoad={handleImageLoad}
          />
          {!imageLoaded && !imageError && (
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
        {hasChip && (
          <span
            style={{
              color: "var(--vscode-terminal-ansiGreen)",
            }}
          >
            CHIP
          </span>
        )}
      </div>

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

      <style>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}

export const DeviceNode = memo(DeviceNodeComponent);
