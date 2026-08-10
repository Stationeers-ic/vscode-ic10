import { useMemo } from "react";
import { DEVICES, getPortTypes } from "../ic10-devices";

const IMAGE_BASE_URL = "https://assets.ic10.dev";

export interface DeviceInfo {
  prefabName: string;
  title: string;
  hash: number;
  image: string | null;
  ports: Array<{
    name: string;
    networkTypes: string[];
  }>;
  logics: Array<{
    name: string;
    permissions: string[];
  }>;
  slots: Array<{
    SlotName: string;
    SlotType: string;
    SlotIndex: number;
    logic: string[];
  }>;
  hasChip: boolean;
  hasMemory: boolean;
  memoryAccess: string | null;
  memorySize: number | null;
  tags: string[];
}

// Cache for computed device info
let devicesCache: Map<string, DeviceInfo> | null = null;

function getDevicesCache(): Map<string, DeviceInfo> {
  if (devicesCache) return devicesCache;

  devicesCache = new Map();

  for (const deviceData of Object.values(DEVICES)) {
    if (!deviceData) continue;

    const ports: Array<{ name: string; networkTypes: string[] }> = [];
    const connections = deviceData.connections || [];

    for (const portName of connections) {
      const networkTypes = getPortTypes(portName);
      if (networkTypes.length > 0) {
        ports.push({ name: portName, networkTypes: networkTypes as string[] });
      }
    }

    const info: DeviceInfo = {
      prefabName: deviceData.PrefabName || "",
      title: deviceData.Title || "",
      hash: deviceData.PrefabHash || 0,
      image: deviceData.image ? `${IMAGE_BASE_URL}${deviceData.image}` : null,
      ports,
      logics: (deviceData.logics || []) as Array<{ name: string; permissions: string[] }>,
      slots: (deviceData.slots || []) as Array<{
        SlotName: string;
        SlotType: string;
        SlotIndex: number;
        logic: string[];
      }>,
      hasChip: deviceData.hasChip || false,
      hasMemory: deviceData.hasMemory || false,
      memoryAccess: deviceData.memoryAccess || null,
      memorySize: deviceData.memorySize || null,
      tags: deviceData.tags || [],
    };

    devicesCache.set(info.prefabName, info);
  }

  return devicesCache;
}

/**
 * Get device info by PrefabName
 */
export function getDeviceInfo(prefabName: string): DeviceInfo | undefined {
  return getDevicesCache().get(prefabName);
}

/**
 * Get all devices sorted by title
 */
export function getAllDevices(): DeviceInfo[] {
  return Array.from(getDevicesCache().values()).sort((a, b) => a.title.localeCompare(b.title));
}

/**
 * Get compatible network types for a port name
 */
export function getPortNetworkTypes(portName: string): string[] {
  return getPortTypes(portName) as string[];
}

/**
 * Get compatible network types for a device's port
 * Handles "default" port mapping
 */
export function getDevicePortNetworkTypes(prefabName: string, portName: string): string[] {
  const deviceInfo = getDeviceInfo(prefabName);
  if (!deviceInfo) return [];

  // Try exact match
  const portInfo = deviceInfo.ports.find((p) => p.name === portName);
  if (portInfo) return portInfo.networkTypes;

  // "default" maps to the first port
  if (portName === "default" && deviceInfo.ports.length > 0) {
    return deviceInfo.ports[0].networkTypes;
  }

  return [];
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
    getPortNetworkTypes,
    getDevicePortNetworkTypes,
  };
}
