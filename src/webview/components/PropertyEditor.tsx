import { Chip, Housing, Items } from "@stationeers-ic/ic10";
import { useMemo, useState } from "react";
import { useDeviceData } from "../hooks/useDeviceData";
import { useEditorStore } from "../store";
import { PinsTab } from "./PinsTab";
import { PortsTab } from "./PortsTab";
import { PropsTab } from "./PropsTab";
import { SlotsTab } from "./SlotsTab";
import "./PropertyEditor.css";

interface PropertyEditorProps {
  deviceId: number;
}

export function PropertyEditor({ deviceId }: PropertyEditorProps) {
  const builder = useEditorStore((st) => st.builder);
  const fileNames = useEditorStore((st) => st.fileNames);
  const assignChip = useEditorStore((st) => st.assignChip);

  const { getDevice } = useDeviceData();

  const device = builder.Devices.get(deviceId);

  const rawData = useMemo(() => {
    if (!device) return undefined;
    return getDevice(device.rawData.PrefabName);
  }, [device?.rawData.PrefabName, getDevice, device]);

  const [activeTab, setActiveTab] = useState<"ports" | "props" | "slots" | "pins">("ports");

  const isHousing = device instanceof Housing;
  const housing = isHousing ? device : null;
  const chipId = isHousing ? device.chip?.id : undefined;
  const chipFile = chipId !== undefined ? fileNames.get(chipId) : undefined;
  const availableChips = Array.from(builder.Chips.values()).filter(
    (chip) => chip.housing === undefined || chip.housing.id === deviceId,
  );

  if (!device) {
    return <div style={{ padding: "12px", color: "var(--vscode-descriptionForeground)" }}>Device not found</div>;
  }

  const imageUrl = rawData?.image || null;
  const title = rawData?.Title || device.rawData.PrefabName;

  const allPorts = device.ports.getAllPorts();
  const fixedPorts: string[] = Array.from(allPorts.keys());

  const portNetworkMap = new Map<string, string>();
  for (const entry of device.ports) {
    portNetworkMap.set(entry.port, entry.network.id);
  }

  const currentProps = new Map<string, number>();
  if (device.props) {
    for (const prop of device.props) {
      currentProps.set(prop.logicName, prop.value);
    }
  }

  const currentSlots = new Map<number, { item: string; count: number; chipId?: number }>();
  if (device.slots) {
    for (const [slotIndex, slot] of device.slots) {
      if (slot.hasItem()) {
        const item = slot.getItem();
        if (item) {
          currentSlots.set(slotIndex, {
            item: Items.getByKey(item.hash) ?? String(item.hash),
            count: item.count,
            chipId: item instanceof Chip ? item.id : undefined,
          });
        }
      }
    }
  }

  const tabs = [
    { id: "ports", label: `Ports (${fixedPorts.length})` },
    { id: "props", label: "Props" },
    { id: "slots", label: "Slots" },
    ...(isHousing && housing.pin_count > 0 ? [{ id: "pins", label: `Pins (${housing.pin_count})` }] : []),
  ];

  return (
    <div className="property-editor">
      <div className="property-editor__header">
        {imageUrl && (
          <img
            src={imageUrl}
            alt={title}
            className="property-editor__header-img"
            onError={(e) => {
              (e.target as HTMLImageElement).style.display = "none";
            }}
          />
        )}
        <div>
          <div className="property-editor__header-title">{title}</div>
          <div className="property-editor__header-subtitle">
            ID: {device.id} | Prefab: {device.rawData.PrefabName}
          </div>
          {rawData && (
            <div className="property-editor__header-stats">
              {fixedPorts.length} ports | {currentProps.size} props | {currentSlots.size} slots
              {device.hasMemory && " | Memory"}
              {chipId !== undefined && ` | Chip: ${chipId}`}
              {chipFile && ` (${chipFile})`}
            </div>
          )}
        </div>
      </div>

      {isHousing && (
        <div className="property-editor__chip-assignment">
          <label htmlFor={`device-chip-${device.id}`}>Assigned chip</label>
          <select
            id={`device-chip-${device.id}`}
            value={chipId ?? ""}
            onChange={(event) => assignChip(device.id, event.target.value ? Number(event.target.value) : null)}
            className="select-input"
          >
            <option value="">No chip</option>
            {availableChips.map((chip) => (
              <option key={chip.id} value={chip.id}>
                Chip #{chip.id} — {fileNames.get(chip.id) || `chip${chip.id}.ic10`}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="property-editor__tabs">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id as "ports" | "props" | "slots" | "pins")}
            className={`property-editor__tab${activeTab === tab.id ? " property-editor__tab--active" : ""}`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="property-editor__content">
        {activeTab === "ports" && (
          <PortsTab device={device} fixedPorts={fixedPorts} portNetworkMap={portNetworkMap} builder={builder} />
        )}
        {activeTab === "props" && <PropsTab device={device} rawData={rawData} currentProps={currentProps} />}
        {activeTab === "slots" && <SlotsTab device={device} rawData={rawData} currentSlots={currentSlots} />}
        {activeTab === "pins" && housing && <PinsTab housing={housing} builder={builder} />}
      </div>

      {rawData && (
        <div className="property-editor__footer">
          {rawData.hasMemory && <span>Memory | </span>}
          {rawData.hasChip && <span>Has Chip | </span>}
          Tags: {rawData.tags.slice(0, 5).join(", ")}
          {rawData.tags.length > 5 && ` +${rawData.tags.length - 5}`}
        </div>
      )}
    </div>
  );
}
