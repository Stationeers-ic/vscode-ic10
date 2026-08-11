import { Builer, DevicePorts, type NetworkType } from "@stationeers-ic/ic10";
import { create } from "zustand";
import { decodeMeta, encodeMeta } from "./meta";

export interface NodePosition {
  x: number;
  y: number;
}

// Get ALL compatible network types for two ports
function getCompatibleNetworkTypes(portA: string, portB: string): NetworkType[] {
  const typesA = DevicePorts.getPortTypes(portA as any);
  const typesB = DevicePorts.getPortTypes(portB as any);
  return typesA.filter((t) => typesB.includes(t));
}

// Get compatible network type (first match) — kept for backward compat
function getCompatibleNetworkType(portA: string, portB: string): NetworkType | null {
  const types = getCompatibleNetworkTypes(portA, portB);
  return types.length > 0 ? types[0] : null;
}

// Find a port entry that matches the given port name (or "default" mapping) AND network type
function findPortEntryForType(
  ports: Array<{ port: string; network: string }> | undefined,
  portName: string,
  networkType: NetworkType,
  networks: Array<{ id: string; type: string }>,
): { port: string; network: string } | undefined {
  if (!ports) return undefined;
  return ports.find((p) => {
    const matchesPort = p.port === portName || (p.port === "default" && portName === getDefaultPortName({ ports }));
    if (!matchesPort) return false;
    // Check that the network for this entry has the matching type
    const net = networks.find((n) => n.id === p.network);
    return net?.type === networkType;
  });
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

      console.log("[connectPorts] Starting:", { sourceDeviceId, sourcePort, targetDeviceId, targetPort });

      // Find the devices
      const sourceDevice = data.devices.find((d) => d.id === sourceDeviceId);
      const targetDevice = data.devices.find((d) => d.id === targetDeviceId);
      if (!sourceDevice || !targetDevice) {
        console.log("[connectPorts] Device not found, aborting");
        return {};
      }

      // Get ALL compatible network types
      const compatibleTypes = getCompatibleNetworkTypes(sourcePort, targetPort);
      if (compatibleTypes.length === 0) {
        console.log("[connectPorts] No compatible types, aborting");
        return {};
      }
      console.log("[connectPorts] Compatible types:", compatibleTypes);

      // Network selection algorithm:
      // For each compatible type, check if either port already has a network of that type
      // Priority: target's network > source's network > create new
      let selectedNetworkId: string | undefined;
      let selectedNetworkType: NetworkType | undefined;

      for (const netType of compatibleTypes) {
        const targetEntry = findPortEntryForType(targetDevice.ports, targetPort, netType, data.networks);
        const sourceEntry = findPortEntryForType(sourceDevice.ports, sourcePort, netType, data.networks);

        console.log(`[connectPorts] Checking type "${netType}":`, {
          targetNetwork: targetEntry?.network,
          sourceNetwork: sourceEntry?.network,
        });

        if (targetEntry && sourceEntry) {
          // Both have networks of this type — pick higher ID
          selectedNetworkId = targetEntry.network > sourceEntry.network ? targetEntry.network : sourceEntry.network;
          selectedNetworkType = netType;
          console.log(`[connectPorts] Both have networks, selected: ${selectedNetworkId}`);
          break;
        }
        if (targetEntry) {
          selectedNetworkId = targetEntry.network;
          selectedNetworkType = netType;
          console.log(`[connectPorts] Target has network, selected: ${selectedNetworkId}`);
          break;
        }
        if (sourceEntry) {
          selectedNetworkId = sourceEntry.network;
          selectedNetworkType = netType;
          console.log(`[connectPorts] Source has network, selected: ${selectedNetworkId}`);
          break;
        }
      }

      // If no existing network found, create a new one with the first compatible type
      if (!selectedNetworkId) {
        selectedNetworkType = compatibleTypes[0];
        const existingIds = data.networks.map((n) => n.id);
        let counter = 1;
        selectedNetworkId = `network${counter}`;
        while (existingIds.includes(selectedNetworkId)) {
          counter++;
          selectedNetworkId = `network${counter}`;
        }
        data.networks.push({ id: selectedNetworkId, type: selectedNetworkType });
        console.log(`[connectPorts] Created new network: ${selectedNetworkId} (type: ${selectedNetworkType})`);
      }

      // Ensure the network exists
      if (!data.networks.some((n) => n.id === selectedNetworkId)) {
        data.networks.push({ id: selectedNetworkId, type: selectedNetworkType! });
      }

      // Connect source port — add entry for this network type (don't replace other types)
      if (!sourceDevice.ports) sourceDevice.ports = [];
      const existingSourceForType = findPortEntryForType(
        sourceDevice.ports,
        sourcePort,
        selectedNetworkType!,
        data.networks,
      );
      if (existingSourceForType) {
        // Update existing entry of this type
        existingSourceForType.network = selectedNetworkId;
      } else {
        // Add new entry (port may already have entries for other network types)
        sourceDevice.ports.push({ port: sourcePort, network: selectedNetworkId });
      }

      // Connect target port — same logic
      if (!targetDevice.ports) targetDevice.ports = [];
      const existingTargetForType = findPortEntryForType(
        targetDevice.ports,
        targetPort,
        selectedNetworkType!,
        data.networks,
      );
      if (existingTargetForType) {
        existingTargetForType.network = selectedNetworkId;
      } else {
        targetDevice.ports.push({ port: targetPort, network: selectedNetworkId });
      }

      console.log("[connectPorts] Final ports:", {
        source: sourceDevice.ports,
        target: targetDevice.ports,
      });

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
