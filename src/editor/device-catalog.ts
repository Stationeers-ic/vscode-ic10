import { DEVICES, DevicePorts } from "@stationeers-ic/ic10";
import type { PortType } from "@stationeers-ic/ic10";

const IMAGE_BASE_URL = "https://assets.ic10.dev";

export interface DeviceCatalogEntry {
  prefabName: string;
  title: string;
  hash: number;
  image: string | null;
  ports: Array<{
    name: string;
    networkTypes: string[];
  }>;
  hasChip: boolean;
  hasMemory: boolean;
  tags: string[];
}

let cachedCatalog: DeviceCatalogEntry[] | null = null;

export function getDeviceCatalog(): DeviceCatalogEntry[] {
  if (cachedCatalog) return cachedCatalog;

  const catalog: DeviceCatalogEntry[] = [];

  for (const deviceData of Object.values(DEVICES)) {
    if (!deviceData) continue;

    // Get all ports with their network types
    const ports: Array<{ name: string; networkTypes: string[] }> = [];
    const connections = deviceData.connections || [];

    for (const portName of connections) {
      const networkTypes = DevicePorts.getPortTypes(portName as PortType);
      if (networkTypes.length > 0) {
        ports.push({ name: portName, networkTypes: networkTypes as string[] });
      }
    }

    catalog.push({
      prefabName: deviceData.PrefabName || "",
      title: deviceData.Title || "",
      hash: deviceData.PrefabHash || 0,
      image: deviceData.image ? `${IMAGE_BASE_URL}${deviceData.image}` : null,
      ports,
      hasChip: deviceData.hasChip || false,
      hasMemory: deviceData.hasMemory || false,
      tags: (deviceData.tags as string[]) || [],
    });
  }

  // Sort by title
  catalog.sort((a, b) => a.title.localeCompare(b.title));

  cachedCatalog = catalog;
  return catalog;
}
