import { useCallback, useMemo, useState } from "react";
import { useEditorStore } from "../store";
import type { DeviceProp, DeviceSlot, NetworkType } from "../types";

interface PropertyEditorProps {
  deviceId: number;
}

export function PropertyEditor({ deviceId }: PropertyEditorProps) {
  const devices = useEditorStore((s) => s.environment.devices);
  const networks = useEditorStore((s) => s.environment.networks);
  const chips = useEditorStore((s) => s.environment.chips);
  const updateDevice = useEditorStore((s) => s.updateDevice);
  const getDeviceByPrefabName = useEditorStore((s) => s.getDeviceByPrefabName);

  const device = useMemo(() => devices.find((d) => d.id === deviceId), [devices, deviceId]);
  const deviceData = useMemo(
    () => (device ? getDeviceByPrefabName(device.PrefabName) : undefined),
    [device, getDeviceByPrefabName],
  );

  const [activeTab, setActiveTab] = useState<"general" | "ports" | "props" | "slots">("general");

  if (!device) {
    return <div style={{ padding: "12px", color: "var(--vscode-descriptionForeground)" }}>Device not found</div>;
  }

  const imageUrl = deviceData?.image || null;
  const title = deviceData?.title || device.PrefabName;

  // Get compatible network types for a specific port from catalog data
  // "default" port maps to the first available port in the catalog
  const getCompatibleNetworkTypes = useCallback(
    (portName: string): NetworkType[] => {
      if (!deviceData) return [];

      // Try exact match first
      const portInfo = deviceData.ports.find((p) => p.name === portName);
      if (portInfo) return portInfo.networkTypes as NetworkType[];

      // "default" maps to the first port in the catalog
      if (portName === "default" && deviceData.ports.length > 0) {
        return deviceData.ports[0].networkTypes as NetworkType[];
      }

      return [];
    },
    [deviceData],
  );

  // Logits and slots are not in the new catalog format
  const availableLogics: Array<{ name: string; permissions: string[] }> = [];
  const availableSlots: Array<{ SlotName: string; SlotType: string; SlotIndex: number; logic: string[] }> = [];

  // Current device props
  const currentProps = device.props || [];
  const currentSlots = device.slots || [];

  const handleAddProp = useCallback(() => {
    const existingNames = currentProps.map((p) => p.name);
    const available = availableLogics.filter((l) => !existingNames.includes(l.name));
    if (available.length > 0) {
      const newProp: DeviceProp = {
        name: available[0].name,
        value: 0,
      };
      updateDevice(deviceId, { props: [...currentProps, newProp] });
    }
  }, [deviceId, currentProps, availableLogics, updateDevice]);

  const handleRemoveProp = useCallback(
    (index: number) => {
      const newProps = currentProps.filter((_, i) => i !== index);
      updateDevice(deviceId, { props: newProps });
    },
    [deviceId, currentProps, updateDevice],
  );

  const handlePropChange = useCallback(
    (index: number, field: keyof DeviceProp, value: string | number) => {
      const newProps = [...currentProps];
      newProps[index] = { ...newProps[index], [field]: value };
      updateDevice(deviceId, { props: newProps });
    },
    [deviceId, currentProps, updateDevice],
  );

  const handleAddSlot = useCallback(() => {
    if (availableSlots.length > 0) {
      const newSlot: DeviceSlot = {
        index: currentSlots.length,
        item: availableSlots[0].SlotType,
      };
      updateDevice(deviceId, { slots: [...currentSlots, newSlot] });
    }
  }, [deviceId, currentSlots, availableSlots, updateDevice]);

  const handleRemoveSlot = useCallback(
    (index: number) => {
      const newSlots = currentSlots.filter((_, i) => i !== index);
      updateDevice(deviceId, { slots: newSlots });
    },
    [deviceId, currentSlots, updateDevice],
  );

  const handleSlotChange = useCallback(
    (index: number, field: keyof DeviceSlot, value: string | number) => {
      const newSlots = [...currentSlots];
      newSlots[index] = { ...newSlots[index], [field]: value };
      updateDevice(deviceId, { slots: newSlots });
    },
    [deviceId, currentSlots, updateDevice],
  );

  const handleChipChange = useCallback(
    (chipId: string) => {
      const id = chipId === "" ? undefined : Number.parseInt(chipId, 10);
      updateDevice(deviceId, { chip: id });
    },
    [deviceId, updateDevice],
  );

  const tabs = [
    { id: "general" as const, label: "General" },
    { id: "ports" as const, label: "Ports" },
    ...(availableLogics.length > 0 ? [{ id: "props" as const, label: "Properties" }] : []),
    ...(availableSlots.length > 0 ? [{ id: "slots" as const, label: "Slots" }] : []),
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
        </div>
      </div>

      {/* Tabs */}
      <div
        style={{
          display: "flex",
          borderBottom: "1px solid var(--vscode-widget-border)",
        }}
      >
        {tabs.map((tab) => (
          <button
            key={tab.id}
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
        {activeTab === "general" && (
          <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            {/* Chip assignment */}
            <div>
              <label
                style={{
                  fontSize: "11px",
                  color: "var(--vscode-descriptionForeground)",
                  display: "block",
                  marginBottom: "4px",
                }}
              >
                Assigned Chip:
              </label>
              <select
                value={device.chip ?? ""}
                onChange={(e) => handleChipChange(e.target.value)}
                style={{
                  width: "100%",
                  padding: "6px 8px",
                  backgroundColor: "var(--vscode-input-background)",
                  color: "var(--vscode-input-foreground)",
                  border: "1px solid var(--vscode-input-border)",
                  borderRadius: "2px",
                  fontSize: "12px",
                }}
              >
                <option value="">None</option>
                {chips.map((chip) => (
                  <option key={chip.id} value={chip.id}>
                    Chip #{chip.id} ({chip.file || "no file"})
                  </option>
                ))}
              </select>
            </div>

            {/* Device info */}
            {deviceData && (
              <div
                style={{
                  padding: "8px",
                  backgroundColor: "var(--vscode-editor-background)",
                  borderRadius: "4px",
                  fontSize: "11px",
                }}
              >
                <div style={{ marginBottom: "4px" }}>
                  <strong>Ports:</strong> {deviceData.ports.length}
                </div>
                <div style={{ marginBottom: "4px" }}>
                  <strong>Memory:</strong> {deviceData.hasMemory ? "Yes" : "No"}
                </div>
                <div style={{ marginBottom: "4px" }}>
                  <strong>Tags:</strong> {deviceData.tags.join(", ")}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === "ports" && (
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {device.ports.map((port, index) => {
              const compatibleTypes = getCompatibleNetworkTypes(port.port);
              const compatibleNetworks = networks.filter((net) => compatibleTypes.includes(net.type));

              return (
                <div
                  key={index}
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
                      marginBottom: "8px",
                    }}
                  >
                    <span style={{ fontWeight: 600, fontSize: "12px" }}>{port.port}</span>
                    <button
                      type="button"
                      onClick={() => {
                        const newPorts = device.ports.filter((_, i) => i !== index);
                        updateDevice(deviceId, { ports: newPorts });
                      }}
                      style={{
                        background: "none",
                        border: "none",
                        color: "var(--vscode-errorForeground)",
                        cursor: "pointer",
                        padding: "2px 6px",
                        fontSize: "12px",
                      }}
                    >
                      ✕
                    </button>
                  </div>
                  <div>
                    <label style={{ fontSize: "10px", color: "var(--vscode-descriptionForeground)" }}>Network:</label>
                    <select
                      value={port.network}
                      onChange={(e) => {
                        console.log("[PropertyEditor] Assigning network:", {
                          deviceId,
                          port: port.port,
                          network: e.target.value,
                        });
                        const newPorts = [...device.ports];
                        newPorts[index] = { ...newPorts[index], network: e.target.value };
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
                      <option value="">Unassigned</option>
                      {compatibleNetworks.map((net) => (
                        <option key={net.id} value={net.id}>
                          {net.id} ({net.type})
                        </option>
                      ))}
                    </select>
                    {port.network && compatibleNetworks.length === 0 && (
                      <div style={{ fontSize: "9px", color: "var(--vscode-errorForeground)", marginTop: "2px" }}>
                        No compatible networks available
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {/* Add port button */}
            {deviceData && device.ports.length < deviceData.ports.length && (
              <button
                type="button"
                onClick={() => {
                  const usedPorts = device.ports.map((p) => p.port);
                  const availablePort = deviceData.ports.find((p) => !usedPorts.includes(p.name));
                  if (availablePort) {
                    updateDevice(deviceId, {
                      ports: [...device.ports, { port: availablePort.name, network: "" }],
                    });
                  }
                }}
                style={{
                  padding: "6px",
                  backgroundColor: "var(--vscode-button-secondaryBackground)",
                  color: "var(--vscode-button-secondaryForeground)",
                  border: "1px solid var(--vscode-button-secondaryBorder)",
                  borderRadius: "2px",
                  cursor: "pointer",
                  fontSize: "11px",
                }}
              >
                + Add Port
              </button>
            )}
          </div>
        )}

        {activeTab === "props" && (
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {currentProps.map((prop, index) => {
              const logicInfo = availableLogics.find((l) => l.name === prop.name);
              const canWrite = logicInfo?.permissions.includes("Write");

              return (
                <div
                  key={index}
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
                    <span style={{ fontWeight: 600, fontSize: "12px" }}>{prop.name}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveProp(index)}
                      style={{
                        background: "none",
                        border: "none",
                        color: "var(--vscode-errorForeground)",
                        cursor: "pointer",
                        padding: "2px 6px",
                        fontSize: "12px",
                      }}
                    >
                      ✕
                    </button>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <input
                      type="number"
                      value={prop.value}
                      onChange={(e) => handlePropChange(index, "value", Number.parseFloat(e.target.value) || 0)}
                      disabled={!canWrite}
                      style={{
                        flex: 1,
                        padding: "4px 8px",
                        backgroundColor: "var(--vscode-input-background)",
                        color: "var(--vscode-input-foreground)",
                        border: "1px solid var(--vscode-input-border)",
                        borderRadius: "2px",
                        fontSize: "11px",
                        opacity: canWrite ? 1 : 0.5,
                      }}
                    />
                    <span style={{ fontSize: "10px", color: "var(--vscode-descriptionForeground)" }}>
                      {logicInfo?.permissions.join(", ")}
                    </span>
                  </div>
                </div>
              );
            })}

            {availableLogics.filter((l) => !currentProps.some((p) => p.name === l.name)).length > 0 && (
              <button
                type="button"
                onClick={handleAddProp}
                style={{
                  padding: "6px",
                  backgroundColor: "var(--vscode-button-secondaryBackground)",
                  color: "var(--vscode-button-secondaryForeground)",
                  border: "1px solid var(--vscode-button-secondaryBorder)",
                  borderRadius: "2px",
                  cursor: "pointer",
                  fontSize: "11px",
                }}
              >
                + Add Property
              </button>
            )}
          </div>
        )}

        {activeTab === "slots" && (
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {currentSlots.map((slot, index) => (
              <div
                key={index}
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
                  <span style={{ fontWeight: 600, fontSize: "12px" }}>Slot {slot.index}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveSlot(index)}
                    style={{
                      background: "none",
                      border: "none",
                      color: "var(--vscode-errorForeground)",
                      cursor: "pointer",
                      padding: "2px 6px",
                      fontSize: "12px",
                    }}
                  >
                    ✕
                  </button>
                </div>
                <div>
                  <label style={{ fontSize: "10px", color: "var(--vscode-descriptionForeground)" }}>Item:</label>
                  <select
                    value={slot.item}
                    onChange={(e) => handleSlotChange(index, "item", e.target.value)}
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
                    {availableSlots.map((s) => (
                      <option key={s.SlotType} value={s.SlotType}>
                        {s.SlotName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ))}

            {availableSlots.length > 0 && (
              <button
                type="button"
                onClick={handleAddSlot}
                style={{
                  padding: "6px",
                  backgroundColor: "var(--vscode-button-secondaryBackground)",
                  color: "var(--vscode-button-secondaryForeground)",
                  border: "1px solid var(--vscode-button-secondaryBorder)",
                  borderRadius: "2px",
                  cursor: "pointer",
                  fontSize: "11px",
                }}
              >
                + Add Slot
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
