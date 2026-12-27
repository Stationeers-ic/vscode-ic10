import { useMemo } from "react";

import { useEditorStore } from "../store";
import { ChipsTab } from "./ChipsTab";
import { DevicesTab } from "./DevicesTab";
import { NetworkDetails } from "./NetworkDetails";
import { NetworksTab } from "./NetworksTab";
import { PluginStore } from "./PluginStore";
import { PropertyEditor } from "./PropertyEditor";
import { TabBar } from "./TabBar";
import "./SidePanel.css";

const TABS = [
  { id: "chips", label: "Chips" },
  { id: "devices", label: "Devices" },
  { id: "networks", label: "Networks" },
  { id: "store", label: "Store" },
];

export function SidePanel() {
  const activeTab = useEditorStore((s) => s.activeTab);
  const setActiveTab = useEditorStore((s) => s.setActiveTab);
  const toggleSidePanel = useEditorStore((s) => s.toggleSidePanel);
  const selectedNodeId = useEditorStore((s) => s.selectedNodeId);

  const selectedDeviceId = useMemo(() => {
    if (!selectedNodeId?.startsWith("device-")) return null;
    const id = Number.parseInt(selectedNodeId.replace("device-", ""), 10);
    return Number.isNaN(id) ? null : id;
  }, [selectedNodeId]);

  const selectedNetworkId = useMemo(() => {
    if (!selectedNodeId?.startsWith("network-")) return null;
    return selectedNodeId.replace("network-", "");
  }, [selectedNodeId]);

  const handleBack = () => useEditorStore.getState().setSelectedNode(null);

  const header = (title: string, onBack = handleBack) => (
    <div className="panel__header">
      <div className="panel__header-left">
        <button type="button" onClick={onBack} className="panel__icon-btn" title="Back to list">
          ←
        </button>
        <span className="panel__title">{title}</span>
      </div>
      <button type="button" onClick={toggleSidePanel} className="panel__icon-btn" title="Close panel">
        ✕
      </button>
    </div>
  );

  if (activeTab === "store") {
    return (
      <div className="panel">
        {header("Plugin Store", () => setActiveTab("devices"))}
        <div className="panel__content">
          <PluginStore deviceId={selectedDeviceId ?? undefined} />
        </div>
      </div>
    );
  }

  if (selectedDeviceId !== null) {
    return (
      <div className="panel">
        {header("Device Properties")}
        <div style={{ flex: 1, overflow: "hidden" }}>
          <PropertyEditor deviceId={selectedDeviceId} />
        </div>
      </div>
    );
  }

  if (selectedNetworkId !== null) {
    return (
      <div className="panel">
        {header("Network Properties")}
        <div className="panel__content">
          <NetworkDetails networkId={selectedNetworkId} />
        </div>
      </div>
    );
  }

  return (
    <div className="panel">
      {header("Properties")}
      <TabBar tabs={TABS} activeTab={activeTab} onChange={setActiveTab as (tab: string) => void} />
      <div className="panel__content">
        {activeTab === "chips" && <ChipsTab />}
        {activeTab === "devices" && <DevicesTab />}
        {activeTab === "networks" && <NetworksTab />}
      </div>
    </div>
  );
}
