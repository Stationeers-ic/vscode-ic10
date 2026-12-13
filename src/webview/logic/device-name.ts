import type { Device } from "@stationeers-ic/ic10";

export function getDeviceDisplayName(device: Device): string {
  const prefabName = device.rawData?.PrefabName ?? "";
  const savedName = device.name?.toString().trim() ?? "";
  if (savedName && savedName !== prefabName) return savedName;
  return device.rawData?.Title || savedName || prefabName || "Unknown";
}
