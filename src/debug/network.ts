// Network state extraction for debugger
import type { EnvSchema } from "@stationeers-ic/ic10";

interface NetworkState {
  networkId: string;
  props: Record<string, number>;
}

/**
 * Extract network props visible to a specific chip.
 * A chip sees networks it's connected to via its housing's ports.
 */
export function getNetworksForChip(
  env: EnvSchema,
  chipId: number,
): NetworkState[] {
  if (!env.networks || !env.devices) return [];

  // Find housing device for this chip
  const housing = env.devices.find(
    (d: any) => d.chip === chipId && d.PrefabName?.includes("Housing"),
  ) as any;
  if (!housing?.ports) return [];

  // Get network IDs from housing ports
  const networkIds = new Set(housing.ports.map((p: any) => p.network));

  // Also get networks from connected devices
  if (housing.pins) {
    for (const pin of housing.pins) {
      const device = env.devices.find((d: any) => d.id === pin.device);
      if (device?.ports) {
        for (const port of device.ports) {
          networkIds.add(port.network);
        }
      }
    }
  }

  // Extract props for visible networks
  const result: NetworkState[] = [];
  for (const network of env.networks) {
    if (networkIds.has(network.id) && network.props) {
      const props: Record<string, number> = {};
      for (const prop of network.props) {
        props[prop.name] = prop.value;
      }
      result.push({ networkId: network.id, props });
    }
  }

  return result;
}
