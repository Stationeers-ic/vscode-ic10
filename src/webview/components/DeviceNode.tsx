import { type DevicePorts, Housing, type Device as Ic10Device } from "@stationeers-ic/ic10";
import { Handle, type NodeProps, Position } from "@xyflow/react";
import { memo, useEffect, useState } from "react";
import { getPortColor } from "../constants";
import { useDeviceData } from "../hooks/useDeviceData";
import "./DeviceNode.css";

interface DeviceNodeData {
  device: Ic10Device;
}

const imageCache = new Map<string, { loaded: boolean; error: boolean }>();

function DevicePortHandles({ ports }: { ports: DevicePorts }) {
  const allPorts = ports.getAllPorts();
  if (allPorts.size === 0) return null;
  const firstPortName = allPorts.keys().next().value;
  const color = getPortColor(firstPortName);

  return (
    <>
      <Handle
        type="source"
        position={Position.Left}
        id="left"
        className="device-node__handle"
        style={{ backgroundColor: color }}
      />
      <Handle
        type="target"
        position={Position.Right}
        id="right"
        className="device-node__handle"
        style={{ backgroundColor: color }}
      />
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

function PortInfoTooltip({ ports }: { ports: DevicePorts }) {
  const allPorts = ports.getAllPorts();
  if (allPorts.size === 0) return null;

  const portNames = [...allPorts.keys()].map((name) => name.split(" ")[0]).join("/");

  return <div className="device-node__port-tooltip">{portNames}</div>;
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
  const rawData = getDevice(device.rawData.PrefabName);

  const imageUrl = rawData?.image || null;
  const title = rawData?.Title || device.rawData.PrefabName;
  const isHousing = device instanceof Housing;
  const hasChip = rawData?.hasChip || (isHousing && device.chip !== undefined);
  const fixedPorts = device.ports;

  // Extract connected networks from DevicePorts iterator
  const connectedNetworks: string[] = [];
  for (const entry of device.ports) {
    connectedNetworks.push(entry.network.id);
  }

  return (
    <div className={`device-node${selected ? " device-node--selected" : ""}`}>
      <DevicePortHandles ports={fixedPorts} />
      <DeviceImage imageUrl={imageUrl} title={title} fallbackName={device.rawData.PrefabName} />
      <DeviceName title={title} />
      <DeviceInfo id={device.id} hasChip={hasChip} />
      <PortInfoTooltip ports={fixedPorts} />
      <NetworkIndicator networks={connectedNetworks} />
    </div>
  );
}

export const DeviceNode = memo(DeviceNodeComponent);
