// Shared constants for IC10 webview - eliminates duplication
import type { ChannelPropsSchema, NetworkType } from "@stationeers-ic/ic10";

// ==================== Network Types ====================

export interface NetworkTypeInfo {
  value: NetworkType;
  label: string;
  color: string;
}

export const NETWORK_TYPES: NetworkTypeInfo[] = [
  { value: "data", label: "Data", color: "#22c55e" },
  { value: "power", label: "Power", color: "#f91616" },
  { value: "pipe", label: "Pipe", color: "#e7f222" },
  { value: "liquid", label: "Liquid", color: "#06b6d4" },
  { value: "chute", label: "Chute", color: "#ffffff" },
  { value: "wireless", label: "Wireless", color: "#3b82f6" },
  { value: "landing", label: "Landing", color: "#eb91d2" },
];

// Lookup maps for fast access
export const NETWORK_COLORS: Record<string, string> = Object.fromEntries(NETWORK_TYPES.map((t) => [t.value, t.color]));

export const NETWORK_LABELS: Record<string, string> = Object.fromEntries(NETWORK_TYPES.map((t) => [t.value, t.label]));

export const NETWORK_CHANNELS = Array.from(
  { length: 8 },
  (_, index) => `Channel${index}` as ChannelPropsSchema["name"],
);

// ==================== Port Colors ====================

export const PORT_COLORS: Record<string, string> = {
  "Power Input": "#f97316",
  "Power Output": "#f97316",
  "Data Input": "#22c55e",
  "Data Output": "#22c55e",
  "Landing Pad Input": "#eb91d2",
  "Pipe Input": "#e7f222",
  "Pipe Output": "#e7f222",
  "Pipe Input 2": "#e7f222",
  "Pipe Output 2": "#e7f222",
  "Pipe Waste": "#e7f222",
  "Pipe Liquid Input": "#06b6d4",
  "Pipe Liquid Output": "#06b6d4",
  "Pipe Liquid Input 2": "#06b6d4",
  "Pipe Liquid Output 2": "#06b6d4",
  "Pipe Liquid Waste": "#06b6d4",
  "Chute Input": "#ffffff",
  "Chute Input 2": "#ffffff",
  "Chute Output": "#ffffff",
  "Chute Output 2": "#ffffff",
  default: "#6b7280",
};

export function getPortColor(portType: string): string {
  return PORT_COLORS[portType] || PORT_COLORS.default;
}

// ==================== Port Side Positioning ====================

export type PortSide = "top" | "left" | "right" | "bottom";

export const PORT_SIDE: Record<string, PortSide> = {
  // Top — data ports
  "Data Input": "top",
  "Data Output": "top",
  "Landing Pad Input": "top",
  // Left — inputs
  "Pipe Input": "left",
  "Pipe Input 2": "left",
  "Pipe Liquid Input": "left",
  "Pipe Liquid Input 2": "left",
  "Chute Input": "left",
  // Right — outputs
  "Pipe Output": "right",
  "Pipe Output 2": "right",
  "Pipe Liquid Output": "right",
  "Pipe Liquid Output 2": "right",
  "Pipe Waste": "right",
  "Chute Output": "right",
  "Chute Output 2": "right",
  // Bottom — power
  "Power Input": "bottom",
  "Power Output": "bottom",
};

export function getPortSide(portName: string): PortSide {
  return PORT_SIDE[portName] ?? "bottom";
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
