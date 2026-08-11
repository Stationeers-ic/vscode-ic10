import type { NodePosition } from "../store";

export interface PersistedState {
  nodePositions: Record<number, NodePosition>;
}

export interface SidePanelTab {
  id: "chips" | "devices" | "networks";
  label: string;
}
