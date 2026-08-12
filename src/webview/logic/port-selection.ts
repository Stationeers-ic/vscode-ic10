import type { Builer } from "@stationeers-ic/ic10";
import { DevicePorts } from "@stationeers-ic/ic10";

/**
 * Check if two port names are network-type-compatible.
 */
export function arePortsCompatible(portA: string, portB: string): boolean {
  const typeA = DevicePorts.getPortTypes(portA as any);
  const typeB = DevicePorts.getPortTypes(portB as any);
  return typeA === typeB;
}

/**
 * Resolve "default" port name to the device's data port.
 */
export function resolvePortName(portName: string, deviceId: number, builder: Builer): string {
  if (portName !== "default") return portName;
  const device = builder.Devices.get(deviceId);
  if (!device) return "Data Input";
  const portIndex = device.ports.getDataPortIndex();
  if (portIndex < 0) return "Data Input";
  const allPorts = device.ports.getAllPorts();
  for (const [name, index] of allPorts) {
    if (index === portIndex) return name;
  }
  return "Data Input";
}

interface PortEntry {
  port: string;
  network: string;
}

/**
 * Given two devices on the same network, pick the best compatible port pair.
 * Prefers Data Input/Output, then falls back to any compatible pair.
 */
export function selectChainEdgePorts(
  sourcePorts: PortEntry[],
  targetPorts: PortEntry[],
  networkId: string,
): { sourcePort: string; targetPort: string } | null {
  const srcEntries = sourcePorts.filter((p) => p.network === networkId);
  const tgtEntries = targetPorts.filter((p) => p.network === networkId);

  let bestPair: { sourcePort: string; targetPort: string } | null = null;

  for (const src of srcEntries) {
    for (const tgt of tgtEntries) {
      if (!arePortsCompatible(src.port, tgt.port)) continue;

      const pair = { sourcePort: src.port, targetPort: tgt.port };

      // Prefer Data Input/Output pairs
      const isDataPair =
        (src.port.includes("Data") && tgt.port.includes("Data")) ||
        (src.port.includes("Input") && tgt.port.includes("Output")) ||
        (src.port.includes("Output") && tgt.port.includes("Input"));

      if (isDataPair) return pair;
      if (!bestPair) bestPair = pair;
    }
  }

  return bestPair;
}
