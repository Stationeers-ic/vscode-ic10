import { Builer, DevicePorts, type NetworkType } from "@stationeers-ic/ic10";
import { create } from "zustand";
import { decodeMeta, encodeMeta } from "./meta";

export interface NodePosition {
  x: number;
  y: number;
}

// Get compatible network types for two ports
function getCompatibleNetworkType(portA: string, portB: string): NetworkType | null {
  const typesA = DevicePorts.getPortTypes(portA as any);
  const typesB = DevicePorts.getPortTypes(portB as any);
  for (const t of typesA) {
    if (typesB.includes(t)) return t;
  }
  return null;
}

// Get the default port name for a device from its connections
function getDefaultPortName(device: { PrefabName: string; ports?: Array<{ port: string; network: string }> }): string {
  // Try to find a data input port, then power and data input, then connection
  const connections = device.ports?.map((p) => p.port) || [];
  if (connections.includes("Data Input")) return "Data Input";
  if (connections.includes("Power and Data Input")) return "Power and Data Input";
  if (connections.includes("Connection")) return "Connection";
  return "Connection";
}

// Find connected components in a network's device graph
function findConnectedComponents(
  devices: Array<{ id: number; ports?: Array<{ port: string; network: string }> }>,
  networkId: string,
): number[][] {
  const adjacency = new Map<number, Set<number>>();

  // Build adjacency: two devices are connected if they share this network
  const devicesOnNetwork = devices.filter((d) => d.ports?.some((p) => p.network === networkId));
  for (const dev of devicesOnNetwork) {
    if (!adjacency.has(dev.id)) adjacency.set(dev.id, new Set());
  }

  // All devices on the same network are considered connected (star topology from network)
  if (devicesOnNetwork.length > 1) {
    for (let i = 0; i < devicesOnNetwork.length; i++) {
      for (let j = i + 1; j < devicesOnNetwork.length; j++) {
        adjacency.get(devicesOnNetwork[i].id)?.add(devicesOnNetwork[j].id);
        adjacency.get(devicesOnNetwork[j].id)?.add(devicesOnNetwork[i].id);
      }
    }
  }

  // BFS to find components
  const visited = new Set<number>();
  const components: number[][] = [];

  for (const dev of devicesOnNetwork) {
    if (visited.has(dev.id)) continue;
    const component: number[] = [];
    const queue = [dev.id];
    while (queue.length > 0) {
      const current = queue.shift();
      if (current === undefined || visited.has(current)) continue;
      visited.add(current);
      component.push(current);
      for (const neighbor of adjacency.get(current) || []) {
        if (!visited.has(neighbor)) queue.push(neighbor);
      }
    }
    components.push(component);
  }

  return components;
}

function createDefaultBuilder(): Builer {
  return Builer.from(JSON.stringify({ version: 1, chips: [], devices: [], networks: [] }));
}

// Transform environment JSON: replace "file" with "code" for Builder compatibility
function prepareForBuilder(data: Record<string, unknown>): Record<string, unknown> {
  const chips = ((data.chips as Array<Record<string, unknown>>) || []).map((chip) => {
    const c = { ...chip };
    if (c.file !== undefined) {
      c.code = "";
      delete c.file;
    }
    return c;
  });
  return { ...data, chips };
}

interface EditorState {
  // Builder — единственный источник правды
  builder: Builer;

  // Version counter для React re-render (Zustand не отслеживает мутации Map)
  version: number;

  // Chip file paths из .ic.json (chipId → filePath)
  fileNames: Map<number, string>;

  // UI state
  activeTab: "chips" | "devices" | "networks";
  sidePanelOpen: boolean;
  selectedNodeId: string | null;

  // Node positions (persisted per device ID)
  nodePositions: Record<number, NodePosition>;

  // Actions - Builder
  setBuilderFromJson: (json: string) => void;
  getBuilderJson: () => string;

  // Actions - Chips
  addChip: () => void;
  removeChip: (id: number) => void;

  // Actions - Devices
  addDevice: (catalogItem: { PrefabName: string; connections: string[] }) => void;
  removeDevice: (id: number) => void;

  // Actions - Networks
  addNetwork: () => void;
  updateNetwork: (id: string, updates: { id?: string; type?: string }) => void;
  removeNetwork: (id: string) => void;

  // Actions - Port Connections
  connectPorts: (sourceDeviceId: number, sourcePort: string, targetDeviceId: number, targetPort: string) => void;
  disconnectEdge: (
    networkId: string,
    sourceDeviceId: number,
    sourcePort: string,
    targetDeviceId: number,
    targetPort: string,
  ) => void;

  // Actions - UI
  setActiveTab: (tab: "chips" | "devices" | "networks") => void;
  toggleSidePanel: () => void;
  setSelectedNode: (nodeId: string | null) => void;

  // Actions - Node Positions
  setNodePosition: (deviceId: number, position: NodePosition) => void;
  setNodePositions: (positions: Record<number, NodePosition>) => void;
}

const defaultBuilder = createDefaultBuilder();

export const useEditorStore = create<EditorState>((set, get) => ({
  // Initial state
  builder: defaultBuilder,
  version: 0,
  fileNames: new Map(),
  activeTab: "devices",
  sidePanelOpen: true,
  selectedNodeId: null,
  nodePositions: {},

  // Initialize builder from JSON string (from extension)
  setBuilderFromJson: (json) =>
    set((state) => {
      const rawData = JSON.parse(json);

      // Extract and strip meta before Builder
      const metaEncoded = rawData.meta as string | undefined;
      delete rawData.meta;
      const restoredPositions = metaEncoded ? decodeMeta(metaEncoded) : undefined;

      // Extract chip file names before Builder parsing
      const fileNames = new Map<number, string>();
      for (const chip of rawData.chips || []) {
        if (chip.file) {
          fileNames.set(chip.id, chip.file);
        }
      }

      const data = prepareForBuilder(rawData);
      const builder = Builer.from(JSON.stringify(data));

      // Merge positions: file meta takes precedence
      const mergedPositions = { ...state.nodePositions, ...restoredPositions };

      // Clean up orphaned nodePositions
      const deviceIds = new Set(builder.Devices.keys());
      const cleanedPositions: Record<number, NodePosition> = {};
      for (const [id, pos] of Object.entries(mergedPositions)) {
        if (deviceIds.has(Number(id))) {
          cleanedPositions[Number(id)] = pos;
        }
      }
      return { builder, fileNames, version: state.version + 1, nodePositions: cleanedPositions };
    }),

  // Get builder JSON for saving (restores file names for chips, injects meta)
  getBuilderJson: () => {
    const { builder, fileNames, nodePositions } = get();
    const data = builder.toData();
    // Restore file fields for chips
    for (const chip of data.chips) {
      const fileName = fileNames.get(chip.id);
      if (fileName) {
        (chip as Record<string, unknown>).file = fileName;
        delete (chip as Record<string, unknown>).code;
      }
    }
    // Encode and inject meta
    (data as Record<string, unknown>).meta = encodeMeta(nodePositions);
    return JSON.stringify(data);
  },

  // Add a new chip
  addChip: () =>
    set((state) => {
      const { builder, fileNames } = state;
      const data = builder.toData();
      const maxId = data.chips.reduce((max, c) => Math.max(max, c.id), 0);
      const newId = maxId + 1;
      data.chips.push({ id: newId, code: "" });
      const newBuilder = Builer.from(JSON.stringify(data));
      const newFileNames = new Map(fileNames);
      newFileNames.set(newId, `chip${newId}.ic10`);
      return { builder: newBuilder, fileNames: newFileNames, version: state.version + 1 };
    }),

  // Remove a chip
  removeChip: (id) =>
    set((state) => {
      const { builder, fileNames } = state;
      const data = builder.toData();
      data.chips = data.chips.filter((c) => c.id !== id);
      // Unlink chip from housing devices
      data.devices = data.devices.map((d) => ((d as any).chip === id ? { ...d, chip: undefined } : d));
      const newBuilder = Builer.from(JSON.stringify(data));
      const newFileNames = new Map(fileNames);
      newFileNames.delete(id);
      return { builder: newBuilder, fileNames: newFileNames, version: state.version + 1 };
    }),

  // Add a device (serialize-rebuild for structural change)
  addDevice: (catalogItem) =>
    set((state) => {
      const data = state.builder.toData();
      const maxId = data.devices.reduce((max, d) => Math.max(max, d.id), 0);
      data.devices.push({
        id: maxId + 1,
        PrefabName: catalogItem.PrefabName,
      });
      const newBuilder = Builer.from(JSON.stringify(data));
      return { builder: newBuilder, version: state.version + 1 };
    }),

  // Remove a device (serialize-rebuild for structural change)
  removeDevice: (id) =>
    set((state) => {
      const data = state.builder.toData();
      data.devices = data.devices.filter((d) => d.id !== id);
      const newBuilder = Builer.from(JSON.stringify(data));
      return {
        builder: newBuilder,
        version: state.version + 1,
        selectedNodeId: state.selectedNodeId === `device-${id}` ? null : state.selectedNodeId,
      };
    }),

  // Add a network
  addNetwork: () =>
    set((state) => {
      const data = state.builder.toData();
      const existingIds = data.networks.map((n) => n.id);
      let newId = "network1";
      let counter = 1;
      while (existingIds.includes(newId)) {
        counter++;
        newId = `network${counter}`;
      }
      data.networks.push({ id: newId, type: "data" });
      const newBuilder = Builer.from(JSON.stringify(data));
      return { builder: newBuilder, version: state.version + 1 };
    }),

  // Update network properties (serialize-rebuild)
  updateNetwork: (id, updates) =>
    set((state) => {
      const data = state.builder.toData();
      const newId = updates.id;
      data.networks = data.networks.map((n) => (n.id === id ? { ...n, ...updates } : n));
      if (newId && newId !== id) {
        data.devices = data.devices.map((d) => ({
          ...d,
          ports: d.ports?.map((p) => (p.network === id ? { ...p, network: newId } : p)),
        }));
      }
      const newBuilder = Builer.from(JSON.stringify(data));
      return { builder: newBuilder, version: state.version + 1 };
    }),

  // Remove a network (serialize-rebuild for structural change)
  removeNetwork: (id) =>
    set((state) => {
      const data = state.builder.toData();
      data.networks = data.networks.filter((n) => n.id !== id);
      data.devices = data.devices.map((d) => ({
        ...d,
        ports: d.ports?.filter((p) => p.network !== id),
      }));
      const newBuilder = Builer.from(JSON.stringify(data));
      return { builder: newBuilder, version: state.version + 1 };
    }),

  // Connect two ports with automatic network selection
  connectPorts: (sourceDeviceId, sourcePort, targetDeviceId, targetPort) =>
    set((state) => {
      const { builder } = state;
      const data = builder.toData();

      // Find the devices
      const sourceDevice = data.devices.find((d) => d.id === sourceDeviceId);
      const targetDevice = data.devices.find((d) => d.id === targetDeviceId);
      if (!sourceDevice || !targetDevice) return {};

      // Determine network type from port compatibility
      const networkType = getCompatibleNetworkType(sourcePort, targetPort);
      if (!networkType) return {};

      // Network selection algorithm:
      // 1. Check target port's network
      // 2. Check source port's network
      // 3. If both have networks, pick higher ID
      // 4. If neither has network, create new one
      const targetNetworkId = targetDevice.ports?.find(
        (p) => p.port === targetPort || (p.port === "default" && targetPort === getDefaultPortName(targetDevice)),
      )?.network;
      const sourceNetworkId = sourceDevice.ports?.find(
        (p) => p.port === sourcePort || (p.port === "default" && sourcePort === getDefaultPortName(sourceDevice)),
      )?.network;

      let selectedNetworkId: string;

      if (targetNetworkId && sourceNetworkId) {
        // Both have networks — pick higher ID
        selectedNetworkId = targetNetworkId > sourceNetworkId ? targetNetworkId : sourceNetworkId;
      } else if (targetNetworkId) {
        selectedNetworkId = targetNetworkId;
      } else if (sourceNetworkId) {
        selectedNetworkId = sourceNetworkId;
      } else {
        // Neither has network — create new one
        const existingIds = data.networks.map((n) => n.id);
        let counter = 1;
        selectedNetworkId = `network${counter}`;
        while (existingIds.includes(selectedNetworkId)) {
          counter++;
          selectedNetworkId = `network${counter}`;
        }
        data.networks.push({ id: selectedNetworkId, type: networkType });
      }

      // Ensure the network exists
      if (!data.networks.some((n) => n.id === selectedNetworkId)) {
        data.networks.push({ id: selectedNetworkId, type: networkType });
      }

      // Connect source port
      if (!sourceDevice.ports) sourceDevice.ports = [];
      const existingSourcePort = sourceDevice.ports.find((p) => p.port === sourcePort);
      if (existingSourcePort) {
        existingSourcePort.network = selectedNetworkId;
      } else {
        sourceDevice.ports.push({ port: sourcePort, network: selectedNetworkId });
      }

      // Connect target port
      if (!targetDevice.ports) targetDevice.ports = [];
      const existingTargetPort = targetDevice.ports.find((p) => p.port === targetPort);
      if (existingTargetPort) {
        existingTargetPort.network = selectedNetworkId;
      } else {
        targetDevice.ports.push({ port: targetPort, network: selectedNetworkId });
      }

      const newBuilder = Builer.from(JSON.stringify(data));
      return { builder: newBuilder, version: state.version + 1 };
    }),

  // Disconnect a specific edge (port-to-port connection)
  disconnectEdge: (networkId, sourceDeviceId, sourcePort, targetDeviceId, targetPort) =>
    set((state) => {
      const { builder } = state;
      const data = builder.toData();

      // Remove the port connection from source device
      const sourceDevice = data.devices.find((d) => d.id === sourceDeviceId);
      if (sourceDevice?.ports) {
        sourceDevice.ports = sourceDevice.ports.filter((p) => !(p.port === sourcePort && p.network === networkId));
      }

      // Remove the port connection from target device
      const targetDevice = data.devices.find((d) => d.id === targetDeviceId);
      if (targetDevice?.ports) {
        targetDevice.ports = targetDevice.ports.filter((p) => !(p.port === targetPort && p.network === networkId));
      }

      // Check if any devices still reference this network
      const devicesOnNetwork = data.devices.filter((d) => d.ports?.some((p) => p.network === networkId));

      if (devicesOnNetwork.length === 0) {
        // No devices left — remove the network entirely
        data.networks = data.networks.filter((n) => n.id !== networkId);
      } else if (devicesOnNetwork.length > 1) {
        // Check connectivity — if graph is disconnected, split the network
        const components = findConnectedComponents(data.devices, networkId);
        if (components.length > 1) {
          const networkType = data.networks.find((n) => n.id === networkId)?.type || "data";
          // First component keeps the original network ID
          // Additional components get new networks
          for (let i = 1; i < components.length; i++) {
            const existingIds = data.networks.map((n) => n.id);
            let counter = 1;
            let newNetworkId = `network${counter}`;
            while (existingIds.includes(newNetworkId)) {
              counter++;
              newNetworkId = `network${counter}`;
            }
            data.networks.push({ id: newNetworkId, type: networkType });

            // Update ports for devices in this component
            for (const deviceId of components[i]) {
              const device = data.devices.find((d) => d.id === deviceId);
              if (device?.ports) {
                device.ports = device.ports.map((p) => (p.network === networkId ? { ...p, network: newNetworkId } : p));
              }
            }
          }
        }
      }

      const newBuilder = Builer.from(JSON.stringify(data));
      return { builder: newBuilder, version: state.version + 1 };
    }),

  // UI actions
  setActiveTab: (tab) => set({ activeTab: tab }),
  toggleSidePanel: () => set((state) => ({ sidePanelOpen: !state.sidePanelOpen })),
  setSelectedNode: (nodeId) => set({ selectedNodeId: nodeId }),

  // Node position actions
  setNodePosition: (deviceId, position) =>
    set((state) => ({
      nodePositions: { ...state.nodePositions, [deviceId]: position },
      version: state.version + 1,
    })),

  setNodePositions: (positions) => set({ nodePositions: positions }),
}));
