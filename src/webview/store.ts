import { Builer } from "@stationeers-ic/ic10";
import { create } from "zustand";
import { type ChainEdgeData, connectPortsLogic, disconnectEdgeLogic } from "./logic/network-logic";
import { type ConnectionOrderEntry, decodeMeta, encodeMeta } from "./meta";

export interface NodePosition {
  x: number;
  y: number;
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
    edges: ChainEdgeData[],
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

      const result = connectPortsLogic(data, connectionOrder, sourceDeviceId, sourcePort, targetDeviceId, targetPort);
      if (!result) return {};

      const newBuilder = Builer.from(JSON.stringify(result.data));
      return { builder: newBuilder, version: state.version + 1, connectionOrder: result.connectionOrder };
    }),

  // Disconnect a specific edge (chain edge — removes the source device's port)
  disconnectEdge: (networkId, sourceDeviceId, sourcePort, targetDeviceId, targetPort, edges) =>
    set((state) => {
      const { builder, connectionOrder } = state;
      const data = builder.toData();

      const result = disconnectEdgeLogic(
        data,
        connectionOrder,
        networkId,
        sourceDeviceId,
        sourcePort,
        targetDeviceId,
        targetPort,
        edges,
      );

      const newBuilder = Builer.from(JSON.stringify(result.data));
      return { builder: newBuilder, version: state.version + 1, connectionOrder: result.connectionOrder };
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
