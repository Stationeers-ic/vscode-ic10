import { DEVICES, type DeviceType } from "@stationeers-ic/ic10";
import { useMemo } from "react";

export type { DeviceType };

const IMAGE_BASE_URL = "https://assets.ic10.dev";

// Cache for computed device info
let devicesCache: Map<string, DeviceType> | null = null;

function getDevicesCache(): Map<string, DeviceType> {
  if (devicesCache) return devicesCache;

  devicesCache = new Map();

  for (const rawData of Object.values(DEVICES)) {
    if (!rawData?.PrefabName) continue;
    // Prepend base URL to relative image paths
    if (rawData.image?.startsWith("/")) {
      (rawData as { image: string }).image = `${IMAGE_BASE_URL}${rawData.image}`;
    }
    devicesCache.set(rawData.PrefabName, rawData);
  }

  return devicesCache;
}

/**
 * Get device info by PrefabName
 */
export function getDeviceInfo(prefabName: string): DeviceType | undefined {
  return getDevicesCache().get(prefabName);
}

/**
 * Get all devices sorted by title
 */
export function getAllDevices(): DeviceType[] {
  return Array.from(getDevicesCache().values()).sort((a, b) => a.Title.localeCompare(b.Title));
}

/**
 * Get compatible network types for a device's port
 */
export function getDevicePortNetworkTypes(prefabName: string, _portName: string): string[] {
  const deviceInfo = getDeviceInfo(prefabName);
  if (!deviceInfo) return [];

  return deviceInfo.tags.filter(
    (t) => t === "Electric" || t === "Data" || t === "Pipe" || t === "Chute" || t === "Liquid",
  );
}

/**
 * Hook for accessing device data
 */
export function useDeviceData() {
  const allDevices = useMemo(() => getAllDevices(), []);

  const getDevice = useMemo(() => {
    const cache = getDevicesCache();
    return (prefabName: string) => cache.get(prefabName);
  }, []);

  return {
    allDevices,
    getDevice,
    getDevicePortNetworkTypes,
  };
}
