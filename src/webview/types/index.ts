import type { NodePosition } from "../store";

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
  type: "data" | "power" | "pipe" | "pipeLiquid" | "chute" | "landing";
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

export type NetworkType = Network["type"];

export interface SidePanelTab {
  id: "chips" | "devices" | "networks";
  label: string;
}

export interface PersistedState {
  environment: IC10Environment;
  nodePositions: Record<number, NodePosition>;
}
