import { useCallback, useMemo, useState } from "react";
import { useDeviceData } from "../hooks/useDeviceData";
import { useEditorStore } from "../store";
import type { NetworkType } from "../types";

interface PropertyEditorProps {
  deviceId: number;
}

export function PropertyEditor({ deviceId }: PropertyEditorProps) {
  const devices = useEditorStore((s) => s.environment.devices);
  const networks = useEditorStore((s) => s.environment.networks);
  const _chips = useEditorStore((s) => s.environment.chips);
  const updateDevice = useEditorStore((s) => s.updateDevice);

  const { getDevice, getDevicePortNetworkTypes } = useDeviceData();

  const device = useMemo(() => devices.find((d) => d.id === deviceId), [devices, deviceId]);
  const deviceData = useMemo(() => (device ? getDevice(device.PrefabName) : undefined), [device, getDevice]);

  const [activeTab, setActiveTab] = useState<"ports" | "props" | "slots">("ports");

  const getCompatibleNetworkTypes = useCallback(
    (portName: string): NetworkType[] => {
      return getDevicePortNetworkTypes(device?.PrefabName ?? "", portName) as NetworkType[];
    },
    [device?.PrefabName, getDevicePortNetworkTypes],
  );

  const _syncProps = useCallback(() => {
    if (!deviceData || !device) return;
    const currentPropsNow = device.props || [];
    const fixedPropNames: string[] = [];
    const validProps = currentPropsNow.filter((p) => fixedPropNames.length === 0 || fixedPropNames.includes(p.name));
    if (fixedPropNames.length > 0) {
      const existingNames = validProps.map((p) => p.name);
      const missingProps = fixedPropNames
        .filter((name) => !existingNames.includes(name))
        .map((name) => ({ name, value: 0 }));
      if (missingProps.length > 0 || validProps.length !== currentPropsNow.length) {
        updateDevice(deviceId, { props: [...validProps, ...missingProps] });
      }
    }
  }, [deviceData, device, deviceId, updateDevice]);

  const _syncSlots = useCallback(() => {
    if (!deviceData || !device) return;
    const currentSlotsNow = device.slots || [];
    const fixedSlotDefs: { SlotIndex: number; SlotType: string }[] = [];
    if (fixedSlotDefs.length > 0) {
      const newSlots = fixedSlotDefs.map((slot) => ({
        index: slot.SlotIndex,
        item: slot.SlotType,
      }));
      if (newSlots.length !== currentSlotsNow.length) {
        updateDevice(deviceId, { slots: newSlots });
      }
    }
  }, [deviceData, device, deviceId, updateDevice]);

  if (!device) {
    return <div style={{ padding: "12px", color: "var(--vscode-descriptionForeground)" }}>Device not found</div>;
  }

  const imageUrl = deviceData?.image || null;
  const title = deviceData?.title || device.PrefabName;

  // Fixed port list from device definition
  const fixedPorts = deviceData?.ports || [];

  // Current device props
  const currentProps = device.props || [];
  const currentSlots = device.slots || [];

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
            ID: {device.id} | Prefab: {device.PrefabName}
          </div>
          {deviceData && (
            <div style={{ fontSize: "10px", color: "var(--vscode-descriptionForeground)", marginTop: "2px" }}>
              {fixedPorts.length} ports | {currentProps.length} props | {currentSlots.length} slots
              {deviceData.hasMemory && " | Memory"}
              {device.chip !== undefined && ` | Chip: ${device.chip}`}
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
        {/* PORTS TAB - Fixed ports, only connect/disconnect */}
        {activeTab === "ports" && (
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            <div style={{ fontSize: "11px", color: "var(--vscode-descriptionForeground)", marginBottom: "8px" }}>
              Ports are fixed for this device type. Connect them to networks.
            </div>

            {fixedPorts.map((portDef, _index) => {
              const compatibleTypes = getCompatibleNetworkTypes(portDef.name);
              const compatibleNetworks = networks.filter((net) => compatibleTypes.includes(net.type));

              // Find current port state
              const currentPort = device.ports.find((p) => p.port === portDef.name);
              const currentNetwork = currentPort?.network || "";

              return (
                <div
                  key={portDef.name}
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
                      <span style={{ fontWeight: 600, fontSize: "12px" }}>{portDef.name}</span>
                      <span
                        style={{ fontSize: "9px", color: "var(--vscode-descriptionForeground)", marginLeft: "6px" }}
                      >
                        [{portDef.networkTypes.join(", ")}]
                      </span>
                    </div>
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
                    onChange={(e) => {
                      const newPorts = [...device.ports];
                      const existingIndex = newPorts.findIndex((p) => p.port === portDef.name);

                      if (e.target.value === "") {
                        // Disconnect
                        if (existingIndex !== -1) {
                          newPorts.splice(existingIndex, 1);
                        }
                      } else {
                        // Connect
                        if (existingIndex !== -1) {
                          newPorts[existingIndex] = { ...newPorts[existingIndex], network: e.target.value };
                        } else {
                          newPorts.push({ port: portDef.name, network: e.target.value });
                        }
                      }

                      updateDevice(deviceId, { ports: newPorts });
                    }}
                    style={{
                      width: "100%",
                      padding: "4px 8px",
                      backgroundColor: "var(--vscode-input-background)",
                      color: "var(--vscode-input-foreground)",
                      border: "1px solid var(--vscode-input-border)",
                      borderRadius: "2px",
                      fontSize: "11px",
                    }}
                  >
                    <option value="">Not connected</option>
                    {compatibleNetworks.map((net) => (
                      <option key={net.id} value={net.id}>
                        {net.id} ({net.type})
                      </option>
                    ))}
                  </select>
                </div>
              );
            })}

            {fixedPorts.length === 0 && (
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
            )}
          </div>
        )}

        {/* PROPS TAB - Fixed props from logics */}
        {activeTab === "props" && (
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            <div style={{ fontSize: "11px", color: "var(--vscode-descriptionForeground)", marginBottom: "8px" }}>
              Device properties are fixed. Set initial values for writable properties.
            </div>

            {!deviceData || deviceData.logics.length === 0 ? (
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
            ) : (
              deviceData.logics.map((logic) => {
                const currentValue = currentProps.find((p) => p.name === logic.name);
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
                      value={currentValue?.value ?? 0}
                      disabled={!canWrite}
                      onChange={(e) => {
                        const newValue = Number.parseFloat(e.target.value) || 0;
                        const newProps = currentProps.filter((p) => p.name !== logic.name);
                        if (newValue !== 0) {
                          newProps.push({ name: logic.name, value: newValue });
                        }
                        updateDevice(deviceId, { props: newProps });
                      }}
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
              })
            )}
          </div>
        )}

        {/* SLOTS TAB - Fixed slots from device definition */}
        {activeTab === "slots" && (
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            <div style={{ fontSize: "11px", color: "var(--vscode-descriptionForeground)", marginBottom: "8px" }}>
              Equipment slots are fixed. Select items to place in them.
            </div>

            {currentSlots.length === 0 ? (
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
            ) : (
              deviceData.slots.map((slotDef) => {
                const currentSlot = currentSlots.find((s) => s.index === slotDef.SlotIndex);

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
                        <span
                          style={{ fontSize: "9px", color: "var(--vscode-descriptionForeground)", marginLeft: "6px" }}
                        >
                          Index: {slotDef.SlotIndex}
                        </span>
                      </div>
                      <span style={{ fontSize: "9px", color: "var(--vscode-descriptionForeground)" }}>
                        {slotDef.SlotType}
                      </span>
                    </div>
                    <div style={{ fontSize: "10px", color: "var(--vscode-descriptionForeground)" }}>
                      Current: {currentSlot?.item || "Empty"}
                    </div>
                    <div style={{ fontSize: "10px", color: "var(--vscode-descriptionForeground)", marginTop: "2px" }}>
                      Logic: {slotDef.logic.join(", ")}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Info footer */}
      {deviceData && (
        <div
          style={{
            padding: "8px 12px",
            borderTop: "1px solid var(--vscode-widget-border)",
            fontSize: "10px",
            color: "var(--vscode-descriptionForeground)",
          }}
        >
          {deviceData.hasMemory && <span>Memory | </span>}
          {deviceData.hasChip && <span>Has Chip | </span>}
          Tags: {deviceData.tags.slice(0, 5).join(", ")}
          {deviceData.tags.length > 5 && ` +${deviceData.tags.length - 5}`}
        </div>
      )}
    </div>
  );
}
