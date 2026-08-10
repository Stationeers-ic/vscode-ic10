import { create } from "zustand";
import type { Chip, Device, DeviceCatalogEntry, IC10Environment, Network } from "./types";

export interface NodePosition {
  x: number;
  y: number;
}

interface EditorState {
  // Environment data
  environment: IC10Environment;
  deviceCatalog: DeviceCatalogEntry[];

  // UI state
  activeTab: "chips" | "devices" | "networks";
  sidePanelOpen: boolean;
  selectedNodeId: string | null;

  // Node positions (persisted per device ID)
  nodePositions: Record<number, NodePosition>;

  // Actions - Environment
  setEnvironment: (env: IC10Environment) => void;
  addChip: (chip: Chip) => void;
  updateChip: (id: number, updates: Partial<Chip>) => void;
  removeChip: (id: number) => void;
  addDevice: (device: Device) => void;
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

  // Actions - Device Catalog
  setDeviceCatalog: (catalog: DeviceCatalogEntry[]) => void;

  // Computed
  getDeviceByPrefabName: (prefabName: string) => DeviceCatalogEntry | undefined;
  getNetworkById: (id: string) => Network | undefined;
}

const defaultEnvironment: IC10Environment = {
  version: 1,
  chips: [],
  devices: [],
  networks: [],
};

export const useEditorStore = create<EditorState>((set, get) => ({
  // Initial state
  environment: defaultEnvironment,
  deviceCatalog: [],
  activeTab: "devices",
  sidePanelOpen: true,
  selectedNodeId: null,
  nodePositions: {},

  // Environment actions
  setEnvironment: (env) =>
    set((state) => {
      // Clean up orphaned nodePositions for devices that no longer exist
      const deviceIds = new Set(env.devices.map((d) => d.id));
      const cleanedPositions: Record<number, NodePosition> = {};
      for (const [id, pos] of Object.entries(state.nodePositions)) {
        if (deviceIds.has(Number(id))) {
          cleanedPositions[Number(id)] = pos;
        }
      }
      return { environment: env, nodePositions: cleanedPositions };
    }),

  addChip: (chip) =>
    set((state) => ({
      environment: {
        ...state.environment,
        chips: [...state.environment.chips, chip],
      },
    })),

  updateChip: (id, updates) =>
    set((state) => ({
      environment: {
        ...state.environment,
        chips: state.environment.chips.map((c) => (c.id === id ? { ...c, ...updates } : c)),
      },
    })),

  removeChip: (id) =>
    set((state) => ({
      environment: {
        ...state.environment,
        chips: state.environment.chips.filter((c) => c.id !== id),
        devices: state.environment.devices.map((d) => (d.chip === id ? { ...d, chip: undefined } : d)),
      },
    })),

  addDevice: (device) =>
    set((state) => ({
      environment: {
        ...state.environment,
        devices: [...state.environment.devices, device],
      },
    })),

  updateDevice: (id, updates) =>
    set((state) => ({
      environment: {
        ...state.environment,
        devices: state.environment.devices.map((d) => (d.id === id ? { ...d, ...updates } : d)),
      },
    })),

  removeDevice: (id) =>
    set((state) => ({
      environment: {
        ...state.environment,
        devices: state.environment.devices.filter((d) => d.id !== id),
      },
      selectedNodeId: state.selectedNodeId === `device-${id}` ? null : state.selectedNodeId,
    })),

  addNetwork: (network) =>
    set((state) => ({
      environment: {
        ...state.environment,
        networks: [...state.environment.networks, network],
      },
    })),

  updateNetwork: (id, updates) =>
    set((state) => {
      const newId = updates.id;
      const networks = state.environment.networks.map((n) => (n.id === id ? { ...n, ...updates } : n));

      // If network ID changed, update all device port references
      let devices = state.environment.devices;
      if (newId && newId !== id) {
        devices = devices.map((d) => ({
          ...d,
          ports: d.ports.map((p) => (p.network === id ? { ...p, network: newId } : p)),
        }));
      }

      return {
        environment: {
          ...state.environment,
          networks,
          devices,
        },
      };
    }),

  removeNetwork: (id) =>
    set((state) => ({
      environment: {
        ...state.environment,
        networks: state.environment.networks.filter((n) => n.id !== id),
        devices: state.environment.devices.map((d) => ({
          ...d,
          ports: d.ports.filter((p) => p.network !== id),
        })),
      },
    })),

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

  // Device catalog
  setDeviceCatalog: (catalog) => set({ deviceCatalog: catalog }),

  // Computed helpers
  getDeviceByPrefabName: (prefabName) => {
    return get().deviceCatalog.find((d) => d.PrefabName === prefabName);
  },

  getNetworkById: (id) => {
    return get().environment.networks.find((n) => n.id === id);
  },
}));
