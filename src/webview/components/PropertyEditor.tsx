import { Builer, Housing } from "@stationeers-ic/ic10";
import { useCallback, useMemo, useState } from "react";
import { useDeviceData } from "../hooks/useDeviceData";
import { useEditorStore } from "../store";
import * as s from "../styles";

interface PropertyEditorProps {
  deviceId: number;
}

export function PropertyEditor({ deviceId }: PropertyEditorProps) {
  const builder = useEditorStore((st) => st.builder);
  const version = useEditorStore((st) => st.version);
  const fileNames = useEditorStore((st) => st.fileNames);

  const { getDevice } = useDeviceData();

  const device = builder.Devices.get(deviceId);

  const rawData = useMemo(() => {
    if (!device) return undefined;
    return getDevice(device.rawData.PrefabName);
  }, [device?.rawData.PrefabName, getDevice, version]);

  const [activeTab, setActiveTab] = useState<"ports" | "props" | "slots">("ports");

  const isHousing = device instanceof Housing;
  const chipId = isHousing ? device.chip?.id : undefined;
  const chipFile = chipId !== undefined ? fileNames.get(chipId) : undefined;

  if (!device) {
    return <div style={{ padding: "12px", color: "var(--vscode-descriptionForeground)" }}>Device not found</div>;
  }

  const imageUrl = rawData?.image || null;
  const title = rawData?.Title || device.rawData.PrefabName;

  // Port names from device definition
  const fixedPorts: string[] = rawData?.connections || [];

  // Port → network mapping from DevicePorts iterator
  const portNetworkMap = new Map<string, string>();
  for (const entry of device.ports) {
    portNetworkMap.set(entry.port, entry.network.id);
  }

  // Current props from DeviceProps iterator
  const currentProps = new Map<string, number>();
  if (device.props) {
    for (const prop of device.props) {
      currentProps.set(prop.logicName, prop.value);
    }
  }

  // Current slots from DeviceSlots iterator
  const currentSlots = new Map<number, { item: string; count: number }>();
  if (device.slots) {
    for (const [slotIndex, slot] of device.slots) {
      if (slot.hasItem()) {
        const item = slot.getItem();
        if (item) {
          currentSlots.set(slotIndex, { item: String(item.hash), count: item.count });
        }
      }
    }
  }

  const tabs = [
    { id: "ports" as const, label: `Ports (${fixedPorts.length})` },
    { id: "props" as const, label: `Props` },
    { id: "slots" as const, label: `Slots` },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      {/* Device header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "12px",
          padding: "12px",
          borderBottom: "1px solid var(--vscode-widget-border)",
        }}
      >
        {imageUrl && (
          <img
            src={imageUrl}
            alt={title}
            style={{
              width: "48px",
              height: "48px",
              objectFit: "contain",
              backgroundColor: "var(--vscode-editor-background)",
              borderRadius: "4px",
              padding: "4px",
            }}
            onError={(e) => {
              (e.target as HTMLImageElement).style.display = "none";
            }}
          />
        )}
        <div>
          <div style={{ fontWeight: 600, fontSize: "14px" }}>{title}</div>
          <div style={{ fontSize: "11px", color: "var(--vscode-descriptionForeground)" }}>
            ID: {device.id} | Prefab: {device.rawData.PrefabName}
          </div>
          {rawData && (
            <div style={{ fontSize: "10px", color: "var(--vscode-descriptionForeground)", marginTop: "2px" }}>
              {fixedPorts.length} ports | {currentProps.size} props | {currentSlots.size} slots
              {device.hasMemory && " | Memory"}
              {chipId !== undefined && ` | Chip: ${chipId}`}
              {chipFile && ` (${chipFile})`}
            </div>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: "flex", borderBottom: "1px solid var(--vscode-widget-border)" }}>
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            style={{
              flex: 1,
              padding: "6px 8px",
              background: activeTab === tab.id ? "var(--vscode-tab-activeBackground)" : "transparent",
              border: "none",
              borderBottom: `2px solid ${activeTab === tab.id ? "var(--vscode-focusBorder)" : "transparent"}`,
              color: activeTab === tab.id ? "var(--vscode-tab-activeForeground)" : "var(--vscode-foreground)",
              cursor: "pointer",
              fontSize: "11px",
              fontWeight: activeTab === tab.id ? 600 : 400,
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div style={{ flex: 1, overflow: "auto", padding: "12px" }}>
        {/* PORTS TAB */}
        {activeTab === "ports" && (
          <PortsTab
            device={device}
            fixedPorts={fixedPorts}
            portNetworkMap={portNetworkMap}
            builder={builder}
            version={version}
          />
        )}

        {/* PROPS TAB */}
        {activeTab === "props" && (
          <PropsTab device={device} rawData={rawData} currentProps={currentProps} />
        )}

        {/* SLOTS TAB */}
        {activeTab === "slots" && (
          <SlotsTab rawData={rawData} currentSlots={currentSlots} />
        )}
      </div>

      {/* Info footer */}
      {rawData && (
        <div
          style={{
            padding: "8px 12px",
            borderTop: "1px solid var(--vscode-widget-border)",
            fontSize: "10px",
            color: "var(--vscode-descriptionForeground)",
          }}
        >
          {rawData.hasMemory && <span>Memory | </span>}
          {rawData.hasChip && <span>Has Chip | </span>}
          Tags: {rawData.tags.slice(0, 5).join(", ")}
          {rawData.tags.length > 5 && ` +${rawData.tags.length - 5}`}
        </div>
      )}
    </div>
  );
}

function PortsTab({
  device,
  fixedPorts,
  portNetworkMap,
  builder,
  version,
}: {
  device: import("@stationeers-ic/ic10").Device;
  fixedPorts: string[];
  portNetworkMap: Map<string, string>;
  builder: import("@stationeers-ic/ic10").Builer;
  version: number;
}) {
  const allNetworks = Array.from(builder.Networks.values());

  const handlePortChange = useCallback(
    (portName: string, newNetworkId: string) => {
      // Serialize current state, modify ports, rebuild
      const data = builder.toData();
      const deviceData = data.devices.find((d) => d.id === device.id);
      if (!deviceData) return;

      if (newNetworkId === "") {
        // Disconnect: remove port entry
        deviceData.ports = (deviceData.ports || []).filter((p) => p.port !== portName);
      } else {
        // Connect: update or add port entry
        const existing = (deviceData.ports || []).find((p) => p.port === portName);
        if (existing) {
          existing.network = newNetworkId;
        } else {
          deviceData.ports = deviceData.ports || [];
          deviceData.ports.push({ port: portName, network: newNetworkId });
        }
      }

      // Rebuild builder (triggers store version increment via parent)
      const newBuilder = Builer.from(JSON.stringify(data));
      useEditorStore.setState({ builder: newBuilder, version: version + 1 });
    },
    [device.id, builder, version],
  );

  if (fixedPorts.length === 0) {
    return (
      <div
        style={{
          fontSize: "11px",
          color: "var(--vscode-descriptionForeground)",
          textAlign: "center",
          padding: "20px",
        }}
      >
        No ports for this device type
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
      <div style={{ fontSize: "11px", color: "var(--vscode-descriptionForeground)", marginBottom: "8px" }}>
        Ports are fixed for this device type. Connect them to networks.
      </div>

      {fixedPorts.map((portName) => {
        const currentNetwork = portNetworkMap.get(portName) || "";
        const compatibleNetworks = allNetworks.filter((net) => {
          const portTypes = import("@stationeers-ic/ic10").then((m) => m.DevicePorts.getPortTypes(portName));
          return true; // simplified - show all networks
        });

        return (
          <div
            key={portName}
            style={{
              padding: "8px",
              border: "1px solid var(--vscode-widget-border)",
              borderRadius: "4px",
              backgroundColor: "var(--vscode-editor-background)",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "4px",
              }}
            >
              <span style={{ fontWeight: 600, fontSize: "12px" }}>{portName}</span>
              {currentNetwork && (
                <span
                  style={{
                    fontSize: "9px",
                    padding: "1px 4px",
                    backgroundColor: "var(--vscode-terminal-ansiGreen)",
                    color: "#fff",
                    borderRadius: "2px",
                  }}
                >
                  {currentNetwork}
                </span>
              )}
            </div>

            <select
              value={currentNetwork}
              onChange={(e) => handlePortChange(portName, e.target.value)}
              style={s.selectInput}
            >
              <option value="">Not connected</option>
              {allNetworks.map((net) => (
                <option key={net.id} value={net.id}>
                  {net.id} ({net.type})
                </option>
              ))}
            </select>
          </div>
        );
      })}
    </div>
  );
}

function PropsTab({
  device,
  rawData,
  currentProps,
}: {
  device: import("@stationeers-ic/ic10").Device;
  rawData: import("@stationeers-ic/ic10").DeviceType | undefined;
  currentProps: Map<string, number>;
}) {
  const version = useEditorStore((st) => st.version);

  const handlePropChange = useCallback(
    (propName: string, value: number) => {
      if (device.props) {
        device.props.forceWrite(propName, value);
        useEditorStore.setState({ version: version + 1 });
      }
    },
    [device, version],
  );

  if (!rawData || !rawData.logics || rawData.logics.length === 0) {
    return (
      <div
        style={{
          fontSize: "11px",
          color: "var(--vscode-descriptionForeground)",
          textAlign: "center",
          padding: "20px",
        }}
      >
        No properties available for this device
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
      <div style={{ fontSize: "11px", color: "var(--vscode-descriptionForeground)", marginBottom: "8px" }}>
        Device properties are fixed. Set initial values for writable properties.
      </div>

      {rawData.logics.map((logic) => {
        const currentValue = currentProps.get(logic.name) ?? 0;
        const canWrite = logic.permissions.includes("Write");

        return (
          <div
            key={logic.name}
            style={{
              padding: "8px",
              border: "1px solid var(--vscode-widget-border)",
              borderRadius: "4px",
              backgroundColor: "var(--vscode-editor-background)",
              opacity: canWrite ? 1 : 0.6,
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "4px",
              }}
            >
              <span style={{ fontWeight: 600, fontSize: "12px" }}>{logic.name}</span>
              <span style={{ fontSize: "9px", color: "var(--vscode-descriptionForeground)" }}>
                {logic.permissions.join(", ")}
              </span>
            </div>
            <input
              type="number"
              value={currentValue}
              disabled={!canWrite}
              onChange={(e) => handlePropChange(logic.name, Number.parseFloat(e.target.value) || 0)}
              style={{
                width: "100%",
                padding: "4px 8px",
                backgroundColor: "var(--vscode-input-background)",
                color: "var(--vscode-input-foreground)",
                border: "1px solid var(--vscode-input-border)",
                borderRadius: "2px",
                fontSize: "11px",
                opacity: canWrite ? 1 : 0.5,
              }}
            />
          </div>
        );
      })}
    </div>
  );
}

function SlotsTab({
  rawData,
  currentSlots,
}: {
  rawData: import("@stationeers-ic/ic10").DeviceType | undefined;
  currentSlots: Map<number, { item: string; count: number }>;
}) {
  if (!rawData || !rawData.slots || rawData.slots.length === 0) {
    return (
      <div
        style={{
          fontSize: "11px",
          color: "var(--vscode-descriptionForeground)",
          textAlign: "center",
          padding: "20px",
        }}
      >
        No slots available for this device
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
      <div style={{ fontSize: "11px", color: "var(--vscode-descriptionForeground)", marginBottom: "8px" }}>
        Equipment slots are fixed. Select items to place in them.
      </div>

      {rawData.slots.map((slotDef) => {
        const currentSlot = currentSlots.get(slotDef.SlotIndex);

        return (
          <div
            key={`slot-${slotDef.SlotIndex}`}
            style={{
              padding: "8px",
              border: "1px solid var(--vscode-widget-border)",
              borderRadius: "4px",
              backgroundColor: "var(--vscode-editor-background)",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "4px",
              }}
            >
              <div>
                <span style={{ fontWeight: 600, fontSize: "12px" }}>{slotDef.SlotName}</span>
                <span style={{ fontSize: "9px", color: "var(--vscode-descriptionForeground)", marginLeft: "6px" }}>
                  Index: {slotDef.SlotIndex}
                </span>
              </div>
              <span style={{ fontSize: "9px", color: "var(--vscode-descriptionForeground)" }}>{slotDef.SlotType}</span>
            </div>
            <div style={{ fontSize: "10px", color: "var(--vscode-descriptionForeground)" }}>
              Current: {currentSlot ? `${currentSlot.item} x${currentSlot.count}` : "Empty"}
            </div>
            <div style={{ fontSize: "10px", color: "var(--vscode-descriptionForeground)", marginTop: "2px" }}>
              Logic: {slotDef.logic.join(", ")}
            </div>
          </div>
        );
      })}
    </div>
  );
}
