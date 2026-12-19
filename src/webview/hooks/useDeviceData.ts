import {
  type Device as Ic10Device,
  DeviceClasses,
  DevicesByPrefabName,
  type DeviceType,
  i18n,
  Languages,
} from "@stationeers-ic/ic10";

export type { DeviceType };

type DeviceClass = (typeof DeviceClasses)[number];

const IMAGE_BASE_URL = "https://assets.ic10.dev";

// Initialize i18n once at module load time
i18n.init({
  lng: "en",
  fallbackLng: "en",
  debug: false,
  resources: Languages,
});

// Cache for computed device info (built from DeviceClasses)
let devicesCache: Map<string, DeviceType> | null = null;

function getDevicesCache(): Map<string, DeviceType> {
  if (devicesCache) return devicesCache;

  devicesCache = new Map();

  for (const cls of DeviceClasses) {
    try {
      const instance = new (cls as new (args: Record<string, unknown>) => InstanceType<typeof cls>)({});
      const rawData = instance.rawData as unknown as DeviceType;
      if (!rawData?.PrefabName) continue;
      // Prepend base URL to relative image paths
      if (rawData.image?.startsWith("/")) {
        (rawData as { image: string }).image = `${IMAGE_BASE_URL}${rawData.image}`;
      }
      devicesCache.set(rawData.PrefabName, rawData);
    } catch (_e) {
      // Skip devices that fail to instantiate
    }
  }

  return devicesCache;
}

/**
 * Get device class by PrefabName
 */
export function getDeviceClass(prefabName: string): Ic10Device {
  const cls = (DevicesByPrefabName as Record<string, DeviceClass | undefined>)[prefabName];
  if (!cls) {
    throw `not found ${prefabName}`;
  }
  return new cls({});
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
  return Array.from(getDevicesCache().values());
}

/**
 * Get compatible network types for a device's port
 */
export function getDevicePortNetworkTypes(prefabName: string, _portName: string): string[] {
  const deviceInfo = getDeviceInfo(prefabName);
  if (!deviceInfo) return [];

  return deviceInfo.tags;
}

/**
 * Hook for accessing device data
 */
export function useDeviceData() {
  const allDevices = getAllDevices();

  const getDevice = (prefabName: string) => getDevicesCache().get(prefabName);

  return {
    allDevices,
    getDevice,
    getDeviceClass,
    getDevicePortNetworkTypes,
  };
}
