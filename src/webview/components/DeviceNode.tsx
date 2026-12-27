import { type Device as Ic10Device, DevicePorts, Housing } from "@stationeers-ic/ic10";
import { Handle, type NodeProps, Position } from "@xyflow/react";
import { memo, useEffect, useMemo, useState } from "react";

import { getPortColor, getPortSide, type PortSide } from "../constants";
import { useDeviceData } from "../hooks/useDeviceData";
import { getDeviceDisplayName } from "../logic/device-name";
import { useEditorStore } from "../store";
import { OpenSourceButton } from "./OpenSourceButton";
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

function getPortsBySide(portNames: string[]): Map<PortSide, string[]> {
  const grouped = new Map<PortSide, string[]>();
  for (const portName of portNames) {
    const side = getPortSide(portName);
    if (!grouped.has(side)) grouped.set(side, []);
    const ports = grouped.get(side) ?? [];
    if (!ports.includes(portName)) ports.push(portName);
  }
  return grouped;
}

function DevicePortHandles({ portNames }: { portNames: string[] }) {
  const portsBySide = useMemo(() => getPortsBySide(portNames), [portNames]);

  if (portNames.length === 0) return null;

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
                title={`${portName}\nType: ${DevicePorts.getPortTypes(portName as any)}`}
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

function DeviceInfo({ id, hasChip, chipFile }: { id: number; hasChip: boolean; chipFile?: string }) {
  return (
    <div className="device-node__info">
      <span>ID:{id}</span>
      {chipFile ? (
        <OpenSourceButton source={chipFile} kind="chip" label="Open chip source" className="device-node__chip-source">
          CHIP ↗
        </OpenSourceButton>
      ) : (
        hasChip && <span className="device-node__chip-badge">CHIP</span>
      )}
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
  const fileNames = useEditorStore((state) => state.fileNames);
  const { getDevice } = useDeviceData();
  const prefabName = device.rawData?.PrefabName || "";
  const rawData = getDevice(prefabName);

  const imageUrl = rawData?.image || null;
  const title = getDeviceDisplayName(device);
  const isHousing = device instanceof Housing;
  const hasChip = rawData?.hasChip || (isHousing && device.chip !== undefined);
  const chipFile = isHousing && device.chip ? fileNames.get(device.chip.id) : undefined;

  // Get expanded port names from DevicePorts (matches toData() output)
  const portNames = useMemo(() => {
    return Array.from(device.ports.getAllPorts().keys());
  }, [device.ports]);

  // Extract connected networks from DevicePorts iterator
  const connectedNetworks: string[] = [];
  for (const entry of device.ports) {
    connectedNetworks.push(entry.network.id);
  }

  return (
    <div className={`device-node${selected ? " device-node--selected" : ""}`}>
      <DevicePortHandles portNames={portNames} />
      <DeviceImage imageUrl={imageUrl} title={title} fallbackName={prefabName || "Unknown"} />
      <DeviceName title={title} />
      <DeviceInfo id={device.id} hasChip={hasChip} chipFile={chipFile} />
      <NetworkIndicator networks={connectedNetworks} />
    </div>
  );
}

export const DeviceNode = memo(DeviceNodeComponent);
