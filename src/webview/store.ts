import { Builer, DevicePorts, type NetworkType } from "@stationeers-ic/ic10";
import { create } from "zustand";
import { type ConnectionOrderEntry, decodeMeta, encodeMeta } from "./meta";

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

// Remove networks with 1 or fewer devices and clean up connectionOrder
function cleanupEmptyNetworks(
  data: {
    networks: Array<{ id: string; type: string }>;
    devices: Array<{ id: number; ports?: Array<{ port: string; network: string }> }>;
  },
  connectionOrder: ConnectionOrderEntry,
): void {
  const devicesByNetwork = new Map<string, Set<number>>();
  for (const device of data.devices) {
    if (!device.ports) continue;
    for (const p of device.ports) {
      if (!devicesByNetwork.has(p.network)) devicesByNetwork.set(p.network, new Set());
      devicesByNetwork.get(p.network)?.add(device.id);
    }
  }

  // Network is "empty" if it has 1 or fewer devices
  const networkIdsToRemove = data.networks
    .filter((n) => {
      const count = devicesByNetwork.get(n.id)?.size ?? 0;
      return count <= 1;
    })
    .map((n) => n.id);

  for (const id of networkIdsToRemove) {
    console.log("[cleanup] Removing network with <=1 devices:", id);
    delete connectionOrder[id];
  }
  data.networks = data.networks.filter((n) => !networkIdsToRemove.includes(n.id));

  // Also remove orphaned ports from devices that were in removed networks
  for (const device of data.devices) {
    if (!device.ports) continue;
    device.ports = device.ports.filter((p) => !networkIdsToRemove.includes(p.network));
  }
}

// Get device order timestamp (lower = earlier = first)
function _getDeviceOrder(deviceId: number, networkId: string, connectionOrder: ConnectionOrderEntry): number {
  return connectionOrder[networkId]?.[deviceId] ?? Infinity;
}

// Find which network a device is connected to (by network type).
// Since port direction doesn't matter, we check if the device has ANY port
// on a network of the matching type.
function findNetworkForDevice(
  devices: Array<{ id: number; ports?: Array<{ port: string; network: string }> }>,
  networks: Array<{ id: string; type: string }>,
  deviceId: number,
  networkType: NetworkType,
): string | null {
  const device = devices.find((d) => d.id === deviceId);
  if (!device?.ports) return null;

  for (const p of device.ports) {
    const network = networks.find((n) => n.id === p.network);
    if (network?.type === networkType) return p.network;
  }
  return null;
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

  // Connection order: networkId → deviceId → timestamp (ms)
  connectionOrder: ConnectionOrderEntry;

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

  // Actions - Housing Pin Connections
  connectPin: (housingId: number, pinNumber: number, deviceId: number | null) => void;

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
  connectionOrder: {},

  // Initialize builder from JSON string (from extension)
  setBuilderFromJson: (json) =>
    set((state) => {
      const rawData = JSON.parse(json);

      // Extract and strip meta before Builder
      const metaEncoded = rawData.meta as string | undefined;
      delete rawData.meta;
      const metaData = metaEncoded ? decodeMeta(metaEncoded) : undefined;
      const restoredPositions = metaData?.nodePositions;
      const restoredConnectionOrder = metaData?.connectionOrder;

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

      // Clean up orphaned connectionOrder
      const networkIds = new Set(builder.Networks.keys());
      const cleanedConnectionOrder: ConnectionOrderEntry = {};
      const sourceOrder = restoredConnectionOrder ?? state.connectionOrder;
      for (const [netId, devices] of Object.entries(sourceOrder)) {
        if (!networkIds.has(netId)) continue;
        cleanedConnectionOrder[netId] = {};
        for (const [devId, ts] of Object.entries(devices)) {
          if (deviceIds.has(Number(devId))) {
            cleanedConnectionOrder[netId][Number(devId)] = ts;
          }
        }
      }

      return {
        builder,
        fileNames,
        version: state.version + 1,
        nodePositions: cleanedPositions,
        connectionOrder: cleanedConnectionOrder,
      };
    }),

  // Get builder JSON for saving (restores file names for chips, injects meta)
  getBuilderJson: () => {
    const { builder, fileNames, nodePositions, connectionOrder } = get();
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
    (data as Record<string, unknown>).meta = encodeMeta(nodePositions, connectionOrder);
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
      const newConnectionOrder = { ...state.connectionOrder };
      delete newConnectionOrder[id];
      const newBuilder = Builer.from(JSON.stringify(data));
      return { builder: newBuilder, version: state.version + 1, connectionOrder: newConnectionOrder };
    }),

  /**
   * Connect two ports with new simplified logic.
   *
   * Given source (start) and target (end) points, determine one of three scenarios:
   * 1. Both ports have no network → create a new network, add both devices
   * 2. Both ports are in the SAME network → remove the FIRST device's port from that network
   * 3. Ports are in DIFFERENT networks → move all devices from source's network to target's network, delete source network if empty
   *
   * Connection order (device sorting within network) is tracked in connectionOrder.
   */
  connectPorts: (sourceDeviceId, sourcePort, targetDeviceId, targetPort) =>
    set((state) => {
      const { builder, connectionOrder } = state;
      const data = builder.toData();
      const timestamp = Date.now();
      const newConnectionOrder: ConnectionOrderEntry = JSON.parse(JSON.stringify(connectionOrder));

      console.log("[connectPorts] === START ===", { sourceDeviceId, sourcePort, targetDeviceId, targetPort });

      // 1. Determine compatible network type
      const networkType = getCompatibleNetworkType(sourcePort, targetPort);
      if (!networkType) {
        console.log("[connectPorts] No compatible network type, aborting");
        return {};
      }
      console.log("[connectPorts] Network type:", networkType);

      // 2. Find existing networks for each device (port direction doesn't matter)
      const sourceNetworkId = findNetworkForDevice(data.devices, data.networks, sourceDeviceId, networkType);
      const targetNetworkId = findNetworkForDevice(data.devices, data.networks, targetDeviceId, networkType);

      console.log("[connectPorts] Source network:", sourceNetworkId);
      console.log("[connectPorts] Target network:", targetNetworkId);

      // 3. Determine scenario
      if (!sourceNetworkId && !targetNetworkId) {
        // === SCENARIO 1: Both ports have no network → create new ===
        console.log("[connectPorts] SCENARIO 1: Creating new network");

        const existingIds = data.networks.map((n) => n.id);
        let counter = 1;
        let newNetworkId = `network${counter}`;
        while (existingIds.includes(newNetworkId)) {
          counter++;
          newNetworkId = `network${counter}`;
        }

        data.networks.push({ id: newNetworkId, type: networkType });

        // Add source device port
        const sourceDevice = data.devices.find((d) => d.id === sourceDeviceId);
        if (!sourceDevice) return {};
        if (!sourceDevice.ports) sourceDevice.ports = [];
        sourceDevice.ports.push({ port: sourcePort, network: newNetworkId });

        // Add target device port
        const targetDevice = data.devices.find((d) => d.id === targetDeviceId);
        if (!targetDevice) return {};
        if (!targetDevice.ports) targetDevice.ports = [];
        targetDevice.ports.push({ port: targetPort, network: newNetworkId });

        // Record connection order
        newConnectionOrder[newNetworkId] = {
          [sourceDeviceId]: timestamp,
          [targetDeviceId]: timestamp + 1, // target is slightly later
        };

        console.log("[connectPorts] Created network:", newNetworkId, "order:", newConnectionOrder[newNetworkId]);
      } else if (sourceNetworkId && sourceNetworkId === targetNetworkId) {
        // === SCENARIO 2: Both ports in same network → remove FIRST device's ports from network ===
        console.log("[connectPorts] SCENARIO 2: Both in same network:", sourceNetworkId);

        const networkId = sourceNetworkId;
        const order = newConnectionOrder[networkId] || {};

        // Determine which device was added first
        const sourceOrder = order[sourceDeviceId] ?? Infinity;
        const targetOrder = order[targetDeviceId] ?? Infinity;

        const firstDeviceId = sourceOrder <= targetOrder ? sourceDeviceId : targetDeviceId;

        console.log("[connectPorts] First device:", firstDeviceId);

        // Remove ALL ports of the first device from this network
        const firstDevice = data.devices.find((d) => d.id === firstDeviceId);
        if (firstDevice?.ports) {
          const before = firstDevice.ports.length;
          firstDevice.ports = firstDevice.ports.filter((p) => p.network !== networkId);
          console.log("[connectPorts] Removed port entries:", before - firstDevice.ports.length);
        }

        // Update connection order — remove the device
        if (newConnectionOrder[networkId]) {
          delete newConnectionOrder[networkId][firstDeviceId];
        }

        // Clean up empty network
        const devicesStillOnNetwork = data.devices.filter((d) => d.ports?.some((p) => p.network === networkId));
        if (devicesStillOnNetwork.length === 0) {
          data.networks = data.networks.filter((n) => n.id !== networkId);
          delete newConnectionOrder[networkId];
          console.log("[connectPorts] Network", networkId, "is now empty, deleted");
        }
      } else if (sourceNetworkId && !targetNetworkId) {
        // === SCENARIO 3: Source has network, target doesn't → add target to source's network ===
        console.log("[connectPorts] SCENARIO 3: Adding target to source network:", sourceNetworkId);

        const targetDevice = data.devices.find((d) => d.id === targetDeviceId);
        if (!targetDevice) return {};
        if (!targetDevice.ports) targetDevice.ports = [];
        targetDevice.ports.push({ port: targetPort, network: sourceNetworkId });

        // Record connection order
        if (!newConnectionOrder[sourceNetworkId]) newConnectionOrder[sourceNetworkId] = {};
        newConnectionOrder[sourceNetworkId][targetDeviceId] = timestamp;

        console.log("[connectPorts] Added target to network:", sourceNetworkId);
      } else if (!sourceNetworkId && targetNetworkId) {
        // === SCENARIO 4: Target has network, source doesn't → add source to target's network ===
        console.log("[connectPorts] SCENARIO 4: Adding source to target network:", targetNetworkId);

        const sourceDevice = data.devices.find((d) => d.id === sourceDeviceId);
        if (!sourceDevice) return {};
        if (!sourceDevice.ports) sourceDevice.ports = [];
        sourceDevice.ports.push({ port: sourcePort, network: targetNetworkId });

        // Record connection order
        if (!newConnectionOrder[targetNetworkId]) newConnectionOrder[targetNetworkId] = {};
        newConnectionOrder[targetNetworkId][sourceDeviceId] = timestamp;

        console.log("[connectPorts] Added source to network:", targetNetworkId);
      } else {
        // === SCENARIO 5: Different networks → merge source into target ===
        console.log("[connectPorts] SCENARIO 5: Merging", sourceNetworkId, "into", targetNetworkId);

        // Ensure source device is connected to target network
        const sourceDevice = data.devices.find((d) => d.id === sourceDeviceId);
        if (!sourceDevice) return {};
        if (!sourceDevice.ports) sourceDevice.ports = [];

        // Remove old source port entry, add to target network
        sourceDevice.ports = sourceDevice.ports.filter(
          (p) => !(p.port === sourcePort && p.network === sourceNetworkId),
        );
        sourceDevice.ports.push({ port: sourcePort, network: targetNetworkId });

        // Move ALL other devices from sourceNetworkId to targetNetworkId
        for (const device of data.devices) {
          if (device.id === sourceDeviceId) continue; // already handled
          if (!device.ports) continue;
          const hasSourceNet = device.ports.some((p) => p.network === sourceNetworkId);
          if (!hasSourceNet) continue;

          device.ports = device.ports.map((p) =>
            p.network === sourceNetworkId ? { ...p, network: targetNetworkId } : p,
          );
          console.log("[connectPorts] Moved device", device.id, "from", sourceNetworkId, "to", targetNetworkId);
        }

        // Merge connection order
        const sourceOrder = newConnectionOrder[sourceNetworkId] || {};
        const targetOrder = newConnectionOrder[targetNetworkId] || {};

        // Add source device to target order
        targetOrder[sourceDeviceId] = timestamp;

        // Merge all other devices from source
        for (const [devId, ts] of Object.entries(sourceOrder)) {
          if (Number(devId) === sourceDeviceId) continue;
          if (targetOrder[Number(devId)] === undefined) {
            targetOrder[Number(devId)] = ts;
          }
        }

        newConnectionOrder[targetNetworkId] = targetOrder;
        delete newConnectionOrder[sourceNetworkId];

        // Delete empty source network
        const devicesStillOnSource = data.devices.filter((d) => d.ports?.some((p) => p.network === sourceNetworkId));
        if (devicesStillOnSource.length === 0) {
          data.networks = data.networks.filter((n) => n.id !== sourceNetworkId);
          console.log("[connectPorts] Source network", sourceNetworkId, "deleted (empty)");
        }
      }

      // Cleanup: remove any empty networks
      cleanupEmptyNetworks(data, newConnectionOrder);

      console.log("[connectPorts] === END ===");
      const newBuilder = Builer.from(JSON.stringify(data));
      return { builder: newBuilder, version: state.version + 1, connectionOrder: newConnectionOrder };
    }),

  // Disconnect a specific edge (port-to-port connection)
  disconnectEdge: (networkId, sourceDeviceId, sourcePort, targetDeviceId, targetPort) =>
    set((state) => {
      const { builder, connectionOrder } = state;
      const data = builder.toData();
      const newConnectionOrder: ConnectionOrderEntry = JSON.parse(JSON.stringify(connectionOrder));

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
        delete newConnectionOrder[networkId];
      } else if (devicesOnNetwork.length > 1) {
        // Check connectivity — if graph is disconnected, split the network
        const components = findConnectedComponents(data.devices, networkId);
        if (components.length > 1) {
          const networkType = data.networks.find((n) => n.id === networkId)?.type || "data";
          const oldOrder = newConnectionOrder[networkId] || {};

          // First component keeps the original network ID
          // Additional components get new networks
          const firstComponentDevices = new Set(components[0]);
          newConnectionOrder[networkId] = {};
          for (const [devId, ts] of Object.entries(oldOrder)) {
            if (firstComponentDevices.has(Number(devId))) {
              newConnectionOrder[networkId][Number(devId)] = ts;
            }
          }

          for (let i = 1; i < components.length; i++) {
            const existingIds = data.networks.map((n) => n.id);
            let counter = 1;
            let newNetworkId = `network${counter}`;
            while (existingIds.includes(newNetworkId)) {
              counter++;
              newNetworkId = `network${counter}`;
            }
            data.networks.push({ id: newNetworkId, type: networkType });

            // Transfer connection order for this component
            newConnectionOrder[newNetworkId] = {};
            for (const deviceId of components[i]) {
              const device = data.devices.find((d) => d.id === deviceId);
              if (device?.ports) {
                device.ports = device.ports.map((p) => (p.network === networkId ? { ...p, network: newNetworkId } : p));
              }
              if (oldOrder[deviceId] !== undefined) {
                newConnectionOrder[newNetworkId][deviceId] = oldOrder[deviceId];
              }
            }
          }
        }
      }

      const newBuilder = Builer.from(JSON.stringify(data));
      return { builder: newBuilder, version: state.version + 1, connectionOrder: newConnectionOrder };
    }),

  // Connect a device to a housing pin (or disconnect by passing null)
  connectPin: (housingId, pinNumber, deviceId) =>
    set((state) => {
      const data = state.builder.toData();
      const housingData = data.devices.find((d) => d.id === housingId);
      if (!housingData) return {};

      const pinKey = `d${pinNumber}`;
      let pins = (housingData as any).pins as Array<{ pin: string; device: number }> | undefined;

      if (deviceId === null) {
        // Disconnect: remove the pin entry
        if (pins) {
          pins = pins.filter((p) => p.pin !== pinKey);
          (housingData as any).pins = pins.length > 0 ? pins : undefined;
        }
      } else {
        // Connect: add or update pin entry
        if (!pins) {
          pins = [];
          (housingData as any).pins = pins;
        }
        const existing = pins.find((p) => p.pin === pinKey);
        if (existing) {
          existing.device = deviceId;
        } else {
          pins.push({ pin: pinKey, device: deviceId });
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
