export interface Chip {
  id: number;
  file?: string;
  register_length?: number;
  stack_length?: number;
  SP?: number;
  RA?: number;
  registers?: Array<{ name: string; value: number }>;
  stack?: number[];
  lineNumber?: number;
}

export interface DevicePort {
  port: string;
  network: string;
}

export interface DeviceProp {
  name: string;
  value: number;
}

export interface DeviceSlot {
  index: number;
  item: string;
}

export interface Device {
  id: number;
  name?: string;
  PrefabName: string;
  chip?: number;
  ports: DevicePort[];
  props?: DeviceProp[];
  slots?: DeviceSlot[];
}

export interface Network {
  id: string;
  type: "data" | "power" | "pipe" | "pipeLiquid" | "chute";
}

export interface Project {
  name?: string;
  author?: string;
  description?: string;
  version?: string;
  tags?: string[];
}

export interface IC10Environment {
  version: number;
  project?: Project;
  chips: Chip[];
  devices: Device[];
  networks: Network[];
}

export interface DeviceData {
  id: number;
  Title: string;
  Key: string;
  PrefabName: string;
  PrefabHash: number;
  hasChip: boolean;
  deviceConnectCount: number;
  image: string;
  mods: string[];
  connections: string[];
  hasMemory: boolean;
  memoryAccess: string | null;
  memorySize: number | null;
  logicInstructions: Array<{
    Index: number;
    Info: string;
    Text: string;
  }>;
  slots: Array<{
    SlotName: string;
    SlotType: string;
    SlotIndex: number;
    logic: string[];
  }>;
  tags: string[];
  logics: Array<{
    name: string;
    permissions: string[];
  }>;
}

export type NetworkType = Network["type"];

export interface SidePanelTab {
  id: "chips" | "devices" | "networks";
  label: string;
}
