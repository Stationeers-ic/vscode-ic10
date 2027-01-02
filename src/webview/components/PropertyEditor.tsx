import { Chip, Housing, Items } from "@stationeers-ic/ic10";
import { useMemo, useState } from "react";

import { useDeviceData } from "../hooks/useDeviceData";
import { getDeviceDisplayName } from "../logic/device-name";
import { useEditorStore } from "../store";
import { ChipAssignmentSelect } from "./ChipAssignmentSelect";
import { OpenSourceButton } from "./OpenSourceButton";
import { PinsTab } from "./PinsTab";
import { PluginsTab } from "./PluginsTab";
import { PortsTab } from "./PortsTab";
import { PropsTab } from "./PropsTab";
import { SlotsTab } from "./SlotsTab";
import "./PropertyEditor.css";

interface PropertyEditorProps {
  deviceId: number;
}

type PropertyEditorTab = "ports" | "props" | "slots" | "plugins" | "pins";

export function PropertyEditor({ deviceId }: PropertyEditorProps) {
  const builder = useEditorStore((st) => st.builder);
  const fileNames = useEditorStore((st) => st.fileNames);
  const renameDevice = useEditorStore((st) => st.renameDevice);
  const pinnedProps = useEditorStore((st) => st.pinnedProps[deviceId]);
  const togglePinnedProperty = useEditorStore((st) => st.togglePinnedProperty);
  const chipPinAliases = useEditorStore((st) => st.chipPinAliases);

  const { getDevice } = useDeviceData();

  const device = builder.Devices.get(deviceId);

  const rawData = useMemo(() => {
    if (!device) return undefined;
    return getDevice(device.rawData.PrefabName);
  }, [device?.rawData.PrefabName, getDevice, device]);

  const [activeTab, setActiveTab] = useState<PropertyEditorTab>("ports");

  const isHousing = device instanceof Housing;
  const housing = isHousing ? device : null;
  const chipId = isHousing ? device.chip?.id : undefined;
  const chipFile = chipId !== undefined ? fileNames.get(chipId) : undefined;

  if (!device) {
    return <div style={{ padding: "12px", color: "var(--vscode-descriptionForeground)" }}>Device not found</div>;
  }

  const imageUrl = rawData?.image || null;
  const title = getDeviceDisplayName(device);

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
    { id: "plugins", label: `Plugins (${device.plugins.length})` },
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

      <div className="property-editor__chip-assignment">
        <label htmlFor={`device-name-${device.id}`}>Name</label>
        <input
          key={`${device.id}:${title}`}
          id={`device-name-${device.id}`}
          type="text"
          defaultValue={title}
          onBlur={(event) => {
            if (event.target.value !== title) renameDevice(device.id, event.target.value);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
          }}
          className="text-input"
          aria-label="Device name"
        />
      </div>

      {isHousing && (
        <div className="property-editor__chip-assignment">
          <label htmlFor={`device-chip-${device.id}`}>Assigned chip</label>
          <div className="property-editor__chip-source">
            <ChipAssignmentSelect id={`device-chip-${device.id}`} deviceId={device.id} currentChipId={chipId} />
            <OpenSourceButton source={chipFile} kind="chip" label="Open assigned chip source" />
          </div>
        </div>
      )}

      <div className="property-editor__tabs">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id as PropertyEditorTab)}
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
        {activeTab === "props" && (
          <PropsTab
            device={device}
            rawData={rawData}
            currentProps={currentProps}
            pinnedProps={pinnedProps ?? []}
            onTogglePin={(propertyName) => togglePinnedProperty(deviceId, propertyName)}
          />
        )}
        {activeTab === "slots" && <SlotsTab device={device} rawData={rawData} currentSlots={currentSlots} />}
        {activeTab === "plugins" && <PluginsTab device={device} />}
        {activeTab === "pins" && housing && (
          <PinsTab
            housing={housing}
            builder={builder}
            pinAliases={chipId !== undefined ? chipPinAliases[chipId] : undefined}
          />
        )}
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
