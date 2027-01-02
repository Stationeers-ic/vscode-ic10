import type { NodePosition } from "../store";

export interface PersistedState {
  nodePositions: Record<number, NodePosition>;
}

export interface SidePanelTab {
  id: "chips" | "devices" | "networks";
  label: string;
}

export type PinAliasesByPin = Record<string, string[]>;
export type ChipPinAliases = Record<number, PinAliasesByPin>;

export interface ChipPinAliasesMessage {
  type: "chipPinAliases";
  aliases: ChipPinAliases;
}

export interface LoadEnvironmentMessage {
  type: "loadEnvironment";
  environment: Record<string, unknown>;
  chipPinAliases?: ChipPinAliases;
}
