import { Housing, type Device as Ic10Device } from "@stationeers-ic/ic10";
import { Handle, type NodeProps, Position } from "@xyflow/react";
import { memo, useEffect, useMemo, useState } from "react";
import { getPortColor, getPortSide, type PortSide } from "../constants";
import { useDeviceData } from "../hooks/useDeviceData";
import "./DeviceNode.css";

interface DeviceNodeData {
  device: Ic10Device;
}

const imageCache = new Map<string, { loaded: boolean; error: boolean }>();

const POSITION_MAP: Record<PortSide, Position> = {
  top: Position.Top,
  left: Position.Left,
  right: Position.Right,
  bottom: Position.Bottom,
};

const SIDE_ORDER: PortSide[] = ["top", "left", "right", "bottom"];

function getPortsBySide(connections: string[]): Map<PortSide, string[]> {
  const grouped = new Map<PortSide, string[]>();
  for (const conn of connections) {
    const side = getPortSide(conn);
    if (!grouped.has(side)) grouped.set(side, []);
    const ports = grouped.get(side) ?? [];
    if (!grouped.has(side)) grouped.set(side, ports);
    if (!ports.includes(conn)) ports.push(conn);
  }
  return grouped;
}

function DevicePortHandles({ connections }: { connections: string[] }) {
  const portsBySide = useMemo(() => getPortsBySide(connections), [connections]);

  if (connections.length === 0) return null;

  return (
    <>
      {SIDE_ORDER.map((side) => {
        const ports = portsBySide.get(side);
        if (!ports || ports.length === 0) return null;

        return (
          <div key={side} className={`device-node__handle-side device-node__handle-side--${side}`}>
            {ports.map((portName) => (
              <Handle
                key={portName}
                type="source"
                position={POSITION_MAP[side]}
                id={portName}
                className="device-node__handle"
                style={{ backgroundColor: getPortColor(portName) }}
              />
            ))}
          </div>
        );
      })}
    </>
  );
}

function DeviceImage({
  imageUrl,
  title,
  fallbackName,
}: {
  imageUrl: string | null;
  title: string;
  fallbackName: string;
}) {
  const [imageState, setImageState] = useState<{ loaded: boolean; error: boolean }>(() => {
    if (imageUrl && imageCache.has(imageUrl)) {
      return imageCache.get(imageUrl) ?? { loaded: false, error: false };
    }
    return { loaded: false, error: false };
  });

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

  if (!imageUrl || imageState.error) {
    return <div className="device-node__fallback">{fallbackName.slice(0, 12)}</div>;
  }

  return (
    <div className="device-node__image-container">
      {imageState.loaded ? (
        <img src={imageUrl} alt={title} className="device-node__image" />
      ) : (
        <div className="device-node__spinner" />
      )}
    </div>
  );
}

function DeviceName({ title }: { title: string }) {
  return (
    <div className="device-node__name" title={title}>
      {title}
    </div>
  );
}

function DeviceInfo({ id, hasChip }: { id: number; hasChip: boolean }) {
  return (
    <div className="device-node__info">
      <span>ID:{id}</span>
      {hasChip && <span className="device-node__chip-badge">CHIP</span>}
    </div>
  );
}

function NetworkIndicator({ networks }: { networks: string[] }) {
  if (networks.length === 0) return null;

  return (
    <div className="device-node__network-indicator" title={`Connected to: ${[...new Set(networks)].join(", ")}`} />
  );
}

function DeviceNodeComponent({ data, selected }: NodeProps & { data: DeviceNodeData }) {
  const { device } = data;
  const { getDevice } = useDeviceData();
  const prefabName = device.rawData?.PrefabName || "";
  const rawData = getDevice(prefabName);

  const imageUrl = rawData?.image || null;
  const title = rawData?.Title || prefabName || "Unknown";
  const isHousing = device instanceof Housing;
  const hasChip = rawData?.hasChip || (isHousing && device.chip !== undefined);

  // Get all available port names from device connections
  const connections = useMemo(() => {
    return (device.rawData?.connections as string[] | undefined) || [];
  }, [device.rawData?.connections]);

  console.log("[DeviceNode] rendering:", { id: device.id, prefabName, connections, title });

  // Extract connected networks from DevicePorts iterator
  const connectedNetworks: string[] = [];
  for (const entry of device.ports) {
    connectedNetworks.push(entry.network.id);
  }

  return (
    <div className={`device-node${selected ? " device-node--selected" : ""}`}>
      <div style={{ position: "absolute", top: -20, left: 0, fontSize: 8, color: "red", zIndex: 999 }}>
        NODE-{device.id}
      </div>
      <DevicePortHandles connections={connections} />
      <DeviceImage imageUrl={imageUrl} title={title} fallbackName={prefabName || "Unknown"} />
      <DeviceName title={title} />
      <DeviceInfo id={device.id} hasChip={hasChip} />
      <NetworkIndicator networks={connectedNetworks} />
    </div>
  );
}

export const DeviceNode = memo(DeviceNodeComponent);
