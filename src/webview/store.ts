import { Builer, DevicesByPrefabName } from "@stationeers-ic/ic10";
import { create } from "zustand";
import type { Chip, Device, IC10Environment, Network } from "./types";

export interface NodePosition {
  x: number;
  y: number;
}

function createDefaultBuilder(): Builer {
  return Builer.from(JSON.stringify({ version: 1, chips: [], devices: [], networks: [] }));
}

function rebuildBuilder(builder: Builer): Builer {
  return Builer.from(builder.toJson());
}

// Transform environment JSON: replace "file" with "code" for Builder compatibility
function prepareForBuilder(data: Record<string, unknown>): Record<string, unknown> {
  const chips = ((data.chips as Array<Record<string, unknown>>) || []).map((chip) => {
    const c = { ...chip };
    if (c.file !== undefined) {
      c.code = ""; // Builder EnvSchema only accepts "code", not "file"
      delete c.file;
    }
    return c;
  });
  return { ...data, chips };
}

interface EditorState {
  // Builder — единственный источник правды
  builder: Builer;

  // Snapshot для React (обновляется после каждой мутации)
  environment: IC10Environment;

  // UI state
  activeTab: "chips" | "devices" | "networks";
  sidePanelOpen: boolean;
  selectedNodeId: string | null;

  // Node positions (persisted per device ID)
  nodePositions: Record<number, NodePosition>;

  // Actions - Environment
  setBuilderFromJson: (json: string) => void;
  setEnvironment: (env: IC10Environment) => void;
  addChip: (chip: Chip) => void;
  updateChip: (id: number, updates: Partial<Chip>) => void;
  removeChip: (id: number) => void;
  addDevice: (catalogItem: { PrefabName: string; connections: string[] }) => void;
  updateDevice: (id: number, updates: Partial<Device>) => void;
  removeDevice: (id: number) => void;
  addNetwork: (network: Network) => void;
  updateNetwork: (id: string, updates: Partial<Network>) => void;
  removeNetwork: (id: string) => void;

  // Actions - UI
  setActiveTab: (tab: "chips" | "devices" | "networks") => void;
  toggleSidePanel: () => void;
  setSelectedNode: (nodeId: string | null) => void;

  // Actions - Node Positions
  setNodePosition: (deviceId: number, position: NodePosition) => void;
  setNodePositions: (positions: Record<number, NodePosition>) => void;

  // Computed
  getNetworkById: (id: string) => Network | undefined;
}

const defaultBuilder = createDefaultBuilder();

export const useEditorStore = create<EditorState>((set, get) => ({
  // Initial state
  builder: defaultBuilder,
  environment: defaultBuilder.toData() as IC10Environment,
  activeTab: "devices",
  sidePanelOpen: true,
  selectedNodeId: null,
  nodePositions: {},

  // Initialize builder from JSON string (from extension)
  setBuilderFromJson: (json) =>
    set((state) => {
      const rawData = JSON.parse(json);
      const data = prepareForBuilder(rawData);
      const builder = Builer.from(JSON.stringify(data));
      const environment = builder.toData() as IC10Environment;
      // Clean up orphaned nodePositions
      const deviceIds = new Set(environment.devices.map((d) => d.id));
      const cleanedPositions: Record<number, NodePosition> = {};
      for (const [id, pos] of Object.entries(state.nodePositions)) {
        if (deviceIds.has(Number(id))) {
          cleanedPositions[Number(id)] = pos;
        }
      }
      return { builder, environment, nodePositions: cleanedPositions };
    }),

  // Backward-compatible: set environment by recreating builder
  setEnvironment: (env) =>
    set((state) => {
      const data = prepareForBuilder(env as unknown as Record<string, unknown>);
      const builder = Builer.from(JSON.stringify(data));
      const environment = builder.toData() as IC10Environment;
      const deviceIds = new Set(environment.devices.map((d) => d.id));
      const cleanedPositions: Record<number, NodePosition> = {};
      for (const [id, pos] of Object.entries(state.nodePositions)) {
        if (deviceIds.has(Number(id))) {
          cleanedPositions[Number(id)] = pos;
        }
      }
      return { builder, environment, nodePositions: cleanedPositions };
    }),

  addChip: (chip) =>
    set((state) => {
      const data = state.builder.toData() as IC10Environment;
      data.chips.push(chip);
      const builder = Builer.from(JSON.stringify(data));
      return { builder, environment: builder.toData() as IC10Environment };
    }),

  updateChip: (id, updates) =>
    set((state) => {
      const data = state.builder.toData() as IC10Environment;
      data.chips = data.chips.map((c) => (c.id === id ? { ...c, ...updates } : c));
      const builder = Builer.from(JSON.stringify(data));
      return { builder, environment: builder.toData() as IC10Environment };
    }),

  removeChip: (id) =>
    set((state) => {
      const data = state.builder.toData() as IC10Environment;
      data.chips = data.chips.filter((c) => c.id !== id);
      // Unlink chip from housing devices
      data.devices = data.devices.map((d) => (d.chip === id ? { ...d, chip: undefined } : d));
      const builder = Builer.from(JSON.stringify(data));
      return { builder, environment: builder.toData() as IC10Environment };
    }),

  addDevice: (catalogItem) =>
    set((state) => {
      const data = state.builder.toData() as IC10Environment;
      const maxId = data.devices.reduce((max, d) => Math.max(max, d.id), 0);
      data.devices.push({
        id: maxId + 1,
        PrefabName: catalogItem.PrefabName,
        ports: catalogItem.connections.map((name) => ({ port: name, network: "" })),
      });
      const builder = Builer.from(JSON.stringify(data));
      return { builder, environment: builder.toData() as IC10Environment };
    }),

  updateDevice: (id, updates) =>
    set((state) => {
      const data = state.builder.toData() as IC10Environment;
      data.devices = data.devices.map((d) => (d.id === id ? { ...d, ...updates } : d));
      const builder = Builer.from(JSON.stringify(data));
      return { builder, environment: builder.toData() as IC10Environment };
    }),

  removeDevice: (id) =>
    set((state) => {
      const data = state.builder.toData() as IC10Environment;
      data.devices = data.devices.filter((d) => d.id !== id);
      const builder = Builer.from(JSON.stringify(data));
      return {
        builder,
        environment: builder.toData() as IC10Environment,
        selectedNodeId: state.selectedNodeId === `device-${id}` ? null : state.selectedNodeId,
      };
    }),

  addNetwork: (network) =>
    set((state) => {
      const data = state.builder.toData() as IC10Environment;
      data.networks.push(network);
      const builder = Builer.from(JSON.stringify(data));
      return { builder, environment: builder.toData() as IC10Environment };
    }),

  updateNetwork: (id, updates) =>
    set((state) => {
      const data = state.builder.toData() as IC10Environment;
      const newId = updates.id;
      data.networks = data.networks.map((n) => (n.id === id ? { ...n, ...updates } : n));

      // If network ID changed, update all device port references
      if (newId && newId !== id) {
        data.devices = data.devices.map((d) => ({
          ...d,
          ports: d.ports.map((p) => (p.network === id ? { ...p, network: newId } : p)),
        }));
      }

      const builder = Builer.from(JSON.stringify(data));
      return { builder, environment: builder.toData() as IC10Environment };
    }),

  removeNetwork: (id) =>
    set((state) => {
      const data = state.builder.toData() as IC10Environment;
      data.networks = data.networks.filter((n) => n.id !== id);
      data.devices = data.devices.map((d) => ({
        ...d,
        ports: d.ports.filter((p) => p.network !== id),
      }));
      const builder = Builer.from(JSON.stringify(data));
      return { builder, environment: builder.toData() as IC10Environment };
    }),

  // UI actions
  setActiveTab: (tab) => set({ activeTab: tab }),
  toggleSidePanel: () => set((state) => ({ sidePanelOpen: !state.sidePanelOpen })),
  setSelectedNode: (nodeId) => set({ selectedNodeId: nodeId }),

  // Node position actions
  setNodePosition: (deviceId, position) =>
    set((state) => ({
      nodePositions: { ...state.nodePositions, [deviceId]: position },
    })),

  setNodePositions: (positions) => set({ nodePositions: positions }),

  // Computed helpers
  getNetworkById: (id) => {
    return get().environment.networks.find((n) => n.id === id);
  },
}));
