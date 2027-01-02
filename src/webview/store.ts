import { Builer } from "@stationeers-ic/ic10";
import { create } from "zustand";

import { NETWORK_CHANNELS } from "./constants";
import { migrateLegacyConnections } from "./logic/chain-layout";
import { ensureNodePositions, nextNodePosition } from "./logic/layout";
import {
  cleanupInvalidPins,
  connectPortsLogic,
  deleteSelectionLogic,
  disconnectEdgeLogic,
  disconnectPortLogic,
  type EdgeSelection,
  removeNetworkLogic,
} from "./logic/network-logic";
import { type ConnectionOrderEntry, type ConnectionRecord, decodeMeta, encodeMeta } from "./meta";
import type { ChipPinAliases } from "./types";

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
  dirtyRevision: number;
  lastAddedDeviceId: number | null;

  // Chip file paths из .ic.json (chipId → filePath)
  fileNames: Map<number, string>;
  chipSourceFiles: string[];
  pluginSourceFiles: string[];

  // UI state
  error: string | null;
  activeTab: "chips" | "devices" | "networks" | "store";
  sidePanelOpen: boolean;
  selectedNodeId: string | null;

  // Node positions (persisted per device ID)
  nodePositions: Record<number, NodePosition>;

  // Connection order is retained for migrating legacy editor metadata
  connectionOrder: ConnectionOrderEntry;
  connections: ConnectionRecord[];
  pinnedProps: Record<string, string[]>;
  metaExtras: Record<string, unknown>;
  chipPinAliases: ChipPinAliases;

  // Actions - Builder
  setBuilderFromJson: (json: string) => void;
  getBuilderJson: () => string;

  // Actions - Chips
  addChip: () => void;
  removeChip: (id: number) => void;
  assignChip: (housingId: number, chipId: number | null) => void;
  assignChipFile: (housingId: number, filePath: string) => void;
  renameChipFile: (chipId: number, fileName: string) => void;
  setChipSourceFiles: (files: string[]) => void;
  setPluginSourceFiles: (files: string[]) => void;
  setChipPinAliases: (aliases: ChipPinAliases) => void;
  togglePinnedProperty: (deviceId: number, propertyName: string) => void;
  setDeviceProperty: (deviceId: number, property: string, value: number) => void;
  setSlotItem: (deviceId: number, slotIndex: number, item: string | null, amount?: number) => void;
  setDevicePlugins: (deviceId: number, plugins: string[]) => void;

  // Actions - Devices
  addDevice: (catalogItem: { PrefabName: string; Title?: string; connections: string[] }) => void;
  removeDevice: (id: number) => void;
  removeDevices: (ids: number[]) => void;
  deleteSelection: (deviceIds: number[], edges: EdgeSelection[]) => void;
  renameDevice: (id: number, name: string) => void;

  // Actions - Networks
  addNetwork: (type?: string) => void;
  updateNetwork: (id: string, updates: { id?: string; type?: string }) => void;
  setNetworkChannel: (id: string, channel: number, value: number | null) => void;
  removeNetwork: (id: string) => boolean;

  // Actions - Port Connections
  connectPorts: (sourceDeviceId: number, sourcePort: string, targetDeviceId: number, targetPort: string) => void;
  disconnectEdge: (
    networkId: string,
    sourceDeviceId: number,
    sourcePort: string,
    targetDeviceId: number,
    targetPort: string,
  ) => void;
  setPortNetwork: (deviceId: number, port: string, networkId: string | null) => void;

  // Actions - Housing Pin Connections
  connectPin: (housingId: number, pinNumber: number, deviceId: number | null) => void;

  // Actions - UI
  setError: (error: string | null) => void;
  setActiveTab: (tab: "chips" | "devices" | "networks" | "store") => void;
  toggleSidePanel: () => void;
  setSelectedNode: (nodeId: string | null) => void;

  // Actions - Node Positions
  setNodePosition: (deviceId: number, position: NodePosition) => void;
  setNodePositions: (positions: Record<number, NodePosition>) => void;
  commitNodePositions: (positions: Record<number, NodePosition>) => void;
  clearLastAddedDevice: () => void;
}

const defaultBuilder = createDefaultBuilder();

export const useEditorStore = create<EditorState>((set, get) => ({
  // Initial state
  builder: defaultBuilder,
  version: 0,
  dirtyRevision: 0,
  lastAddedDeviceId: null,
  fileNames: new Map(),
  chipSourceFiles: [],
  pluginSourceFiles: [],
  error: null,
  activeTab: "devices",
  sidePanelOpen: true,
  selectedNodeId: null,
  nodePositions: {},
  connectionOrder: {},
  connections: [],
  pinnedProps: {},
  metaExtras: {},
  chipPinAliases: {},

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
      const pinnedProps = metaData?.pinnedProps ?? {};
      const metaExtras: Record<string, unknown> = {};
      if (metaData) {
        for (const [key, value] of Object.entries(metaData)) {
          if (key !== "nodePositions" && key !== "connectionOrder" && key !== "connections" && key !== "pinnedProps") {
            metaExtras[key] = value;
          }
        }
      }

      // Extract chip file names before Builder parsing
      const fileNames = new Map<number, string>();
      for (const chip of rawData.chips || []) {
        if (chip.file) {
          fileNames.set(chip.id, chip.file);
        }
      }

      const data = prepareForBuilder(rawData);
      const builder = Builer.from(JSON.stringify(data));

      const deviceIds = new Set(builder.Devices.keys());
      const networkIds = new Set(builder.Networks.keys());
      const cleanedPositions = ensureNodePositions(deviceIds, restoredPositions ?? {});

      const cleanedConnectionOrder: ConnectionOrderEntry = {};
      const sourceOrder = restoredConnectionOrder ?? {};
      for (const [netId, devices] of Object.entries(sourceOrder)) {
        if (!networkIds.has(netId)) continue;
        cleanedConnectionOrder[netId] = {};
        for (const [devId, ts] of Object.entries(devices)) {
          if (deviceIds.has(Number(devId))) {
            cleanedConnectionOrder[netId][Number(devId)] = ts;
          }
        }
      }

      const restoredConnections = metaData?.connections ?? migrateLegacyConnections(builder, sourceOrder);
      const connections = restoredConnections.filter(
        (connection) =>
          networkIds.has(connection.networkId) &&
          deviceIds.has(connection.source.deviceId) &&
          deviceIds.has(connection.target.deviceId),
      );

      return {
        builder,
        fileNames,
        version: state.version + 1,
        nodePositions: cleanedPositions,
        connectionOrder: cleanedConnectionOrder,
        connections,
        pinnedProps,
        metaExtras,
        selectedNodeId: null,
        lastAddedDeviceId: null,
        error: null,
      };
    }),

  // Get builder JSON for saving (restores file names for chips, injects meta)
  getBuilderJson: () => {
    const { builder, fileNames, nodePositions, connectionOrder, connections, pinnedProps, metaExtras } = get();
    const data = builder.toData();
    if (!Array.isArray(data.chips) || !Array.isArray(data.devices) || !Array.isArray(data.networks)) {
      throw new Error("Environment serialization returned an incomplete document");
    }
    // Restore file fields for chips
    for (const chip of data.chips) {
      const fileName = fileNames.get(chip.id);
      if (fileName) {
        (chip as Record<string, unknown>).file = fileName;
        delete (chip as Record<string, unknown>).code;
      }
    }
    // Encode and inject meta
    (data as Record<string, unknown>).meta = encodeMeta({
      ...metaExtras,
      nodePositions,
      connectionOrder,
      connections,
      pinnedProps,
    });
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
      return {
        builder: newBuilder,
        fileNames: newFileNames,
        version: state.version + 1,
        dirtyRevision: state.dirtyRevision + 1,
      };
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
      return {
        builder: newBuilder,
        fileNames: newFileNames,
        version: state.version + 1,
        dirtyRevision: state.dirtyRevision + 1,
      };
    }),

  assignChip: (housingId, chipId) =>
    set((state) => {
      try {
        const data = state.builder.toData();
        const housing = data.devices.find((device) => device.id === housingId) as any;
        if (!housing) return { error: "The selected device cannot hold a chip" };
        if (
          chipId !== null &&
          data.devices.some((device) => device.id !== housingId && (device as any).chip === chipId)
        ) {
          return { error: `Chip ${chipId} is already assigned to another device` };
        }
        if (chipId !== null && !data.chips.some((chip) => chip.id === chipId)) {
          return { error: `Chip ${chipId} does not exist` };
        }
        housing.chip = chipId ?? undefined;
        const newBuilder = Builer.from(JSON.stringify(data));
        return { builder: newBuilder, version: state.version + 1, dirtyRevision: state.dirtyRevision + 1, error: null };
      } catch (error) {
        return { error: `Could not assign chip: ${error instanceof Error ? error.message : String(error)}` };
      }
    }),

  assignChipFile: (housingId, filePath) =>
    set((state) => {
      try {
        const data = state.builder.toData();
        const housing = data.devices.find((device) => device.id === housingId) as any;
        if (!housing) return { error: "The selected device cannot hold a chip" };
        const normalizedPath = filePath.replace(/\\/g, "/");
        let chipId = Array.from(state.fileNames.entries()).find(
          ([id, name]) => name.replace(/\\/g, "/") === normalizedPath && data.chips.some((chip) => chip.id === id),
        )?.[0];
        if (chipId === undefined) {
          chipId = typeof housing.chip === "number" ? housing.chip : undefined;
        }
        if (chipId === undefined) {
          chipId = data.chips.reduce((max, chip) => Math.max(max, chip.id), 0) + 1;
          data.chips.push({ id: chipId, code: "" });
        }
        if (data.devices.some((device) => device.id !== housingId && (device as any).chip === chipId)) {
          return { error: `Chip ${chipId} is already assigned to another device` };
        }
        housing.chip = chipId;
        const fileNames = new Map(state.fileNames);
        fileNames.set(chipId, filePath);
        const newBuilder = Builer.from(JSON.stringify(data));
        return {
          builder: newBuilder,
          fileNames,
          version: state.version + 1,
          dirtyRevision: state.dirtyRevision + 1,
          error: null,
        };
      } catch (error) {
        return { error: `Could not assign chip file: ${error instanceof Error ? error.message : String(error)}` };
      }
    }),

  renameChipFile: (chipId, fileName) =>
    set((state) => {
      const fileNames = new Map(state.fileNames);
      fileNames.set(chipId, fileName);
      return { fileNames, version: state.version + 1, dirtyRevision: state.dirtyRevision + 1 };
    }),

  setChipSourceFiles: (files) => set({ chipSourceFiles: files }),
  setPluginSourceFiles: (files) => set({ pluginSourceFiles: files }),

  setChipPinAliases: (chipPinAliases) =>
    set((state) => ({
      chipPinAliases,
      version: state.version + 1,
    })),

  togglePinnedProperty: (deviceId, propertyName) =>
    set((state) => {
      const key = String(deviceId);
      const current = state.pinnedProps[key] ?? [];
      const nextNames = current.includes(propertyName)
        ? current.filter((name) => name !== propertyName)
        : [...current, propertyName];
      const pinnedProps = { ...state.pinnedProps };
      if (nextNames.length > 0) pinnedProps[key] = nextNames;
      else delete pinnedProps[key];
      return {
        pinnedProps,
        version: state.version + 1,
        dirtyRevision: state.dirtyRevision + 1,
      };
    }),

  setDeviceProperty: (deviceId, property, value) =>
    set((state) => {
      try {
        const device = state.builder.Devices.get(deviceId);
        if (!device?.props) return { error: `Device ${deviceId} does not support properties` };
        if (device.props.forceRead(property) === value) return {};
        device.props.forceWrite(property, value);
        return {
          version: state.version + 1,
          dirtyRevision: state.dirtyRevision + 1,
          error: null,
        };
      } catch (error) {
        return { error: `Could not update ${property}: ${error instanceof Error ? error.message : String(error)}` };
      }
    }),

  setSlotItem: (deviceId, slotIndex, item, amount = 1) =>
    set((state) => {
      try {
        const data = state.builder.toData();
        const device = data.devices.find((entry) => entry.id === deviceId);
        if (!device) return { error: "Device not found" };
        const slots = (device.slots ?? []).filter((slot) => slot.index !== slotIndex);
        if (item) slots.push({ index: slotIndex, item: item as any, amount });
        device.slots = slots;
        const newBuilder = Builer.from(JSON.stringify(data));
        return { builder: newBuilder, version: state.version + 1, dirtyRevision: state.dirtyRevision + 1, error: null };
      } catch (error) {
        return { error: `Could not update slot: ${error instanceof Error ? error.message : String(error)}` };
      }
    }),

  setDevicePlugins: (deviceId, plugins) =>
    set((state) => {
      try {
        const data = state.builder.toData();
        const device = data.devices.find((entry) => entry.id === deviceId);
        if (!device) return { error: "Device not found" };
        device.plugins = plugins.length > 0 ? [...plugins] : undefined;
        const newBuilder = Builer.from(JSON.stringify(data));
        return { builder: newBuilder, version: state.version + 1, dirtyRevision: state.dirtyRevision + 1, error: null };
      } catch (error) {
        return { error: `Could not update plugins: ${error instanceof Error ? error.message : String(error)}` };
      }
    }),

  addDevice: (catalogItem) =>
    set((state) => {
      const data = state.builder.toData();
      const newId = data.devices.reduce((max, device) => Math.max(max, device.id), 0) + 1;
      data.devices.push({
        id: newId,
        PrefabName: catalogItem.PrefabName,
        name: catalogItem.Title ?? catalogItem.PrefabName,
      });
      const newBuilder = Builer.from(JSON.stringify(data));
      return {
        builder: newBuilder,
        version: state.version + 1,
        dirtyRevision: state.dirtyRevision + 1,
        nodePositions: { ...state.nodePositions, [newId]: nextNodePosition(state.nodePositions) },
        lastAddedDeviceId: newId,
      };
    }),

  removeDevice: (id) => get().removeDevices([id]),
  removeDevices: (ids) => get().deleteSelection(ids, []),
  deleteSelection: (deviceIds, edges) =>
    set((state) => {
      if (deviceIds.length === 0 && edges.length === 0) return {};
      try {
        const data = state.builder.toData();
        const result = deleteSelectionLogic(data, state.connectionOrder, state.connections, deviceIds, edges);
        const newBuilder = Builer.from(JSON.stringify(result.data));
        const removedDevices = new Set(deviceIds);
        const nodePositions = Object.fromEntries(
          Object.entries(state.nodePositions).filter(([id]) => !removedDevices.has(Number(id))),
        );
        const pinnedProps = Object.fromEntries(
          Object.entries(state.pinnedProps).filter(([id]) => !removedDevices.has(Number(id))),
        );
        const selectedDeviceId = state.selectedNodeId?.startsWith("device-")
          ? Number(state.selectedNodeId.replace("device-", ""))
          : null;
        return {
          builder: newBuilder,
          connections: result.connections,
          connectionOrder: result.connectionOrder,
          nodePositions,
          pinnedProps,
          error: null,
          version: state.version + 1,
          dirtyRevision: state.dirtyRevision + 1,
          selectedNodeId:
            selectedDeviceId !== null && removedDevices.has(selectedDeviceId) ? null : state.selectedNodeId,
          lastAddedDeviceId:
            state.lastAddedDeviceId !== null && removedDevices.has(state.lastAddedDeviceId)
              ? null
              : state.lastAddedDeviceId,
        };
      } catch (error) {
        return { error: `Could not delete selection: ${error instanceof Error ? error.message : String(error)}` };
      }
    }),

  renameDevice: (id, name) =>
    set((state) => {
      const data = state.builder.toData();
      const device = data.devices.find((entry) => entry.id === id);
      if (!device) return { error: "Device not found" };
      device.name = name.trim() || device.PrefabName;
      const newBuilder = Builer.from(JSON.stringify(data));
      return {
        builder: newBuilder,
        version: state.version + 1,
        dirtyRevision: state.dirtyRevision + 1,
        error: null,
      };
    }),

  // Add a network
  addNetwork: (type = "data") =>
    set((state) => {
      const data = state.builder.toData();
      const existingIds = data.networks.map((n) => n.id);
      let newId = "network1";
      let counter = 1;
      while (existingIds.includes(newId)) {
        counter++;
        newId = `network${counter}`;
      }
      data.networks.push({ id: newId, type: type as any });
      const newBuilder = Builer.from(JSON.stringify(data));
      return { builder: newBuilder, version: state.version + 1, dirtyRevision: state.dirtyRevision + 1 };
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
      const connections = state.connections.map((connection) =>
        newId && connection.networkId === id ? { ...connection, networkId: newId } : connection,
      );
      const connectionOrder = JSON.parse(JSON.stringify(state.connectionOrder));
      if (newId && newId !== id && connectionOrder[id]) {
        connectionOrder[newId] = connectionOrder[id];
        delete connectionOrder[id];
      }
      const newBuilder = Builer.from(JSON.stringify(data));
      return {
        builder: newBuilder,
        connections,
        connectionOrder,
        version: state.version + 1,
        dirtyRevision: state.dirtyRevision + 1,
      };
    }),

  setNetworkChannel: (id, channel, value) =>
    set((state) => {
      try {
        const channelName = NETWORK_CHANNELS[channel];
        if (!channelName) return { error: "Channel must be between 0 and 7" };
        if (value !== null && !Number.isFinite(value)) return { error: "Channel value must be a finite number" };

        const data = state.builder.toData();
        const network = data.networks.find((entry) => entry.id === id);
        if (!network) return { error: "Network not found" };

        const props = network.props?.filter((prop) => prop.name !== channelName) ?? [];
        if (value !== null) props.push({ name: channelName, value });
        props.sort((a, b) => NETWORK_CHANNELS.indexOf(a.name) - NETWORK_CHANNELS.indexOf(b.name));
        network.props = props.length > 0 ? props : undefined;

        const newBuilder = Builer.from(JSON.stringify(data));
        return {
          builder: newBuilder,
          version: state.version + 1,
          dirtyRevision: state.dirtyRevision + 1,
          error: null,
        };
      } catch (error) {
        return { error: `Could not update network channel: ${error instanceof Error ? error.message : String(error)}` };
      }
    }),

  // Remove a network (serialize-rebuild for structural change)
  removeNetwork: (id) => {
    let removed = false;
    set((state) => {
      try {
        const data = state.builder.toData();
        const result = removeNetworkLogic(data, state.connectionOrder, state.connections, id);
        const newBuilder = Builer.from(JSON.stringify(result.data));
        removed = true;
        return {
          builder: newBuilder,
          version: state.version + 1,
          dirtyRevision: state.dirtyRevision + 1,
          connectionOrder: result.connectionOrder,
          connections: result.connections,
          error: null,
        };
      } catch (error) {
        return { error: `Could not remove network: ${error instanceof Error ? error.message : String(error)}` };
      }
    });
    return removed;
  },

  /** Connect the exact selected ports and retain the resulting edge in editor metadata. */
  connectPorts: (sourceDeviceId, sourcePort, targetDeviceId, targetPort) =>
    set((state) => {
      const { builder, connectionOrder, connections } = state;
      const data = builder.toData();

      const result = connectPortsLogic(
        data,
        connectionOrder,
        connections,
        sourceDeviceId,
        sourcePort,
        targetDeviceId,
        targetPort,
      );
      if (!result) return {};

      try {
        const newBuilder = Builer.from(JSON.stringify(result.data));
        return {
          builder: newBuilder,
          version: state.version + 1,
          dirtyRevision: state.dirtyRevision + 1,
          connectionOrder: result.connectionOrder,
          connections: result.connections,
          error: null,
        };
      } catch (error) {
        return { error: `Could not connect ports: ${error instanceof Error ? error.message : String(error)}` };
      }
    }),

  // Disconnect only the selected edge and split the network if its graph loses connectivity
  disconnectEdge: (networkId, sourceDeviceId, sourcePort, targetDeviceId, targetPort) =>
    set((state) => {
      const { builder, connectionOrder, connections } = state;
      const data = builder.toData();
      const result = disconnectEdgeLogic(
        data,
        connectionOrder,
        connections,
        networkId,
        sourceDeviceId,
        sourcePort,
        targetDeviceId,
        targetPort,
      );

      try {
        const newBuilder = Builer.from(JSON.stringify(result.data));
        return {
          builder: newBuilder,
          version: state.version + 1,
          dirtyRevision: state.dirtyRevision + 1,
          connectionOrder: result.connectionOrder,
          connections: result.connections,
          error: null,
        };
      } catch (error) {
        return { error: `Could not remove connection: ${error instanceof Error ? error.message : String(error)}` };
      }
    }),

  setPortNetwork: (deviceId, port, networkId) =>
    set((state) => {
      try {
        const data = state.builder.toData();
        const currentNetwork = data.devices
          .find((device) => device.id === deviceId)
          ?.ports?.find((entry) => entry.port === port)?.network;
        if ((currentNetwork ?? null) === networkId) return {};
        const result = disconnectPortLogic(data, state.connectionOrder, state.connections, deviceId, port);
        if (networkId) {
          const device = result.data.devices.find((d) => d.id === deviceId);
          if (!device) return {};
          if (!result.data.networks.some((network) => network.id === networkId)) {
            const network = state.builder.Networks.get(networkId);
            if (!network) return { error: `Network ${networkId} does not exist` };
            result.data.networks.push({ id: network.id, type: network.type });
          }
          device.ports ??= [];
          device.ports.push({ port, network: networkId });
          result.connectionOrder[networkId] ??= {};
          result.connectionOrder[networkId][deviceId] ??= Date.now();
        }
        cleanupInvalidPins(result.data);
        const newBuilder = Builer.from(JSON.stringify(result.data));
        return {
          builder: newBuilder,
          version: state.version + 1,
          dirtyRevision: state.dirtyRevision + 1,
          connectionOrder: result.connectionOrder,
          connections: result.connections,
          error: null,
        };
      } catch (error) {
        return { error: `Could not update port: ${error instanceof Error ? error.message : String(error)}` };
      }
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
      return { builder: newBuilder, version: state.version + 1, dirtyRevision: state.dirtyRevision + 1 };
    }),

  // UI actions
  setError: (error) => set({ error }),
  setActiveTab: (tab) => set({ activeTab: tab }),
  toggleSidePanel: () => set((state) => ({ sidePanelOpen: !state.sidePanelOpen })),
  setSelectedNode: (nodeId) => set({ selectedNodeId: nodeId }),

  // Node position actions
  setNodePosition: (deviceId, position) =>
    set((state) => ({
      nodePositions: { ...state.nodePositions, [deviceId]: position },
      version: state.version + 1,
      dirtyRevision: state.dirtyRevision + 1,
    })),

  setNodePositions: (positions) => set({ nodePositions: positions }),
  commitNodePositions: (positions) =>
    set((state) => ({
      nodePositions: { ...state.nodePositions, ...positions },
      version: state.version + 1,
      dirtyRevision: state.dirtyRevision + 1,
    })),
  clearLastAddedDevice: () => set({ lastAddedDeviceId: null }),
}));
