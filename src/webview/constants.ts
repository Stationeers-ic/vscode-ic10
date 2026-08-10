// Shared constants for IC10 webview - eliminates duplication
import type { NetworkType } from "./types";

// ==================== Network Types ====================

export interface NetworkTypeInfo {
  value: NetworkType;
  label: string;
  color: string;
}

export const NETWORK_TYPES: NetworkTypeInfo[] = [
  { value: "data", label: "Data", color: "#3b82f6" },
  { value: "power", label: "Power", color: "#f97316" },
  { value: "pipe", label: "Pipe", color: "#22c55e" },
  { value: "pipeLiquid", label: "Pipe Liquid", color: "#06b6d4" },
  { value: "chute", label: "Chute", color: "#a855f7" },
];

// Lookup maps for fast access
export const NETWORK_COLORS: Record<string, string> = Object.fromEntries(NETWORK_TYPES.map((t) => [t.value, t.color]));

export const NETWORK_LABELS: Record<string, string> = Object.fromEntries(NETWORK_TYPES.map((t) => [t.value, t.label]));

// ==================== Port Colors ====================

export const PORT_COLORS: Record<string, string> = {
  "Power Input": "#f97316",
  "Power Output": "#f97316",
  "Power and Data Input": "#f97316",
  "Power and Data Output": "#f97316",
  "Data Input": "#3b82f6",
  "Data Output": "#3b82f6",
  "Landing Pad Input": "#3b82f6",
  "Pipe Input": "#22c55e",
  "Pipe Output": "#22c55e",
  "Pipe Input 2": "#22c55e",
  "Pipe Output 2": "#22c55e",
  "Pipe Waste": "#22c55e",
  "Pipe Liquid Input": "#06b6d4",
  "Pipe Liquid Output": "#06b6d4",
  "Pipe Liquid Input 2": "#06b6d4",
  "Pipe Liquid Output 2": "#06b6d4",
  "Pipe Liquid Waste": "#06b6d4",
  "Chute Input": "#a855f7",
  "Chute Input 2": "#a855f7",
  "Chute Output": "#a855f7",
  "Chute Output 2": "#a855f7",
  Connection: "#6b7280",
  default: "#6b7280",
};

export function getPortColor(portType: string): string {
  return PORT_COLORS[portType] || PORT_COLORS.default;
}

// ==================== Node ID Parsing ====================

// Parse device ID from node ID string ("device-123" → 123)
export function parseDeviceId(nodeId: string): number | null {
  if (!nodeId.startsWith("device-")) return null;
  const id = Number.parseInt(nodeId.replace("device-", ""), 10);
  return Number.isNaN(id) ? null : id;
}

// Parse network ID from node ID string ("network-base" → "base")
export function parseNetworkId(nodeId: string): string | null {
  if (!nodeId.startsWith("network-")) return null;
  return nodeId.replace("network-", "");
}

// Create device node ID from device ID
export function deviceIdToNodeId(deviceId: number): string {
  return `device-${deviceId}`;
}

// Create network node ID from network ID
export function networkIdToNodeId(networkId: string): string {
  return `network-${networkId}`;
}
