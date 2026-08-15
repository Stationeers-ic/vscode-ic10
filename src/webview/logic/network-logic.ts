import { DevicePorts, type NetworkType } from "@stationeers-ic/ic10";
import type { ConnectionOrderEntry } from "../meta";
import console from "console";

export interface NetworkData {
  networks: Array<{ id: string; type: string }>;
  devices: Array<{ id: number; ports?: Array<{ port: string; network: string }> }>;
}

export interface NetworkLogicResult {
  data: NetworkData;
  connectionOrder: ConnectionOrderEntry;
}

// Get compatible network type for two ports
function getCompatibleNetworkType(portA: string, portB: string): NetworkType | null {
  const typeA = DevicePorts.getPortTypes(portA as any);
  const typeB = DevicePorts.getPortTypes(portB as any);
  return typeA === typeB ? typeA : null;
}

// Find which network a device is connected to (by network type)
function findNetworkForDevice(
  devices: NetworkData["devices"],
  networks: NetworkData["networks"],
  deviceId: number,
  networkType: NetworkType,
): string | null {
  const device = devices.find((d) => d.id === deviceId);
  if (!device?.ports) return null;

  for (const p of device.ports) {
    const network = networks.find((n) => n.id === p.network);
    if (network?.type === networkType) return p.network;
  }
  return null;
}

// Remove networks with 1 or fewer devices and clean up connectionOrder
export function cleanupEmptyNetworks(data: NetworkData, connectionOrder: ConnectionOrderEntry): void {
  const devicesByNetwork = new Map<string, Set<number>>();
  for (const device of data.devices) {
    if (!device.ports) continue;
    for (const p of device.ports) {
      if (!devicesByNetwork.has(p.network)) devicesByNetwork.set(p.network, new Set());
      devicesByNetwork.get(p.network)?.add(device.id);
    }
  }

  const networkIdsToRemove = data.networks
    .filter((n) => {
      const count = devicesByNetwork.get(n.id)?.size ?? 0;
      return count <= 1;
    })
    .map((n) => n.id);

  for (const id of networkIdsToRemove) {
    delete connectionOrder[id];
  }
  data.networks = data.networks.filter((n) => !networkIdsToRemove.includes(n.id));

  for (const device of data.devices) {
    if (!device.ports) continue;
    device.ports = device.ports.filter((p) => !networkIdsToRemove.includes(p.network));
  }
}

// Auto-increment network ID
export function nextNetworkId(existingIds: string[]): string {
  let counter = 1;
  let id = `network${counter}`;
  while (existingIds.includes(id)) {
    counter++;
    id = `network${counter}`;
  }
  return id;
}

/**
 * Connect two ports — adds the newer device to the network.
 * Returns null if ports are incompatible.
 */
export function connectPortsLogic(
  data: NetworkData,
  connectionOrder: ConnectionOrderEntry,
  sourceDeviceId: number,
  sourcePort: string,
  targetDeviceId: number,
  targetPort: string,
): NetworkLogicResult | null {
  const networkType = getCompatibleNetworkType(sourcePort, targetPort);
  if (!networkType) return null;

  const timestamp = Date.now();
  const newConnectionOrder: ConnectionOrderEntry = JSON.parse(JSON.stringify(connectionOrder));

  const sourceNetworkId = findNetworkForDevice(data.devices, data.networks, sourceDeviceId, networkType);
  const targetNetworkId = findNetworkForDevice(data.devices, data.networks, targetDeviceId, networkType);

  if (!sourceNetworkId && !targetNetworkId) {
    // Scenario 1: Both ports have no network → create new
    const newId = nextNetworkId(data.networks.map((n) => n.id));
    data.networks.push({ id: newId, type: networkType });

    const sourceDevice = data.devices.find((d) => d.id === sourceDeviceId);
    if (!sourceDevice) return null;
    if (!sourceDevice.ports) sourceDevice.ports = [];
    sourceDevice.ports.push({ port: sourcePort, network: newId });

    const targetDevice = data.devices.find((d) => d.id === targetDeviceId);
    if (!targetDevice) return null;
    if (!targetDevice.ports) targetDevice.ports = [];
    targetDevice.ports.push({ port: targetPort, network: newId });

    newConnectionOrder[newId] = {
      [sourceDeviceId]: timestamp,
      [targetDeviceId]: timestamp + 1,
    };
  } else if (sourceNetworkId && sourceNetworkId === targetNetworkId) {
    // Scenario 2: Both ports in same network → remove FIRST device's ports
    const networkId = sourceNetworkId;
    const order = newConnectionOrder[networkId] || {};
    const sourceOrder = order[sourceDeviceId] ?? Infinity;
    const targetOrder = order[targetDeviceId] ?? Infinity;
    const firstDeviceId = sourceOrder <= targetOrder ? sourceDeviceId : targetDeviceId;

    const firstDevice = data.devices.find((d) => d.id === firstDeviceId);
    if (firstDevice?.ports) {
      firstDevice.ports = firstDevice.ports.filter((p) => p.network !== networkId);
    }

    if (newConnectionOrder[networkId]) {
      delete newConnectionOrder[networkId][firstDeviceId];
    }

    const devicesStillOnNetwork = data.devices.filter((d) => d.ports?.some((p) => p.network === networkId));
    if (devicesStillOnNetwork.length === 0) {
      data.networks = data.networks.filter((n) => n.id !== networkId);
      delete newConnectionOrder[networkId];
    }
  } else if (sourceNetworkId && !targetNetworkId) {
    // Scenario 3: Source has network, target doesn't → add target to source's network
    const targetDevice = data.devices.find((d) => d.id === targetDeviceId);
    if (!targetDevice) return null;
    if (!targetDevice.ports) targetDevice.ports = [];
    targetDevice.ports.push({ port: targetPort, network: sourceNetworkId });

    if (!newConnectionOrder[sourceNetworkId]) newConnectionOrder[sourceNetworkId] = {};
    newConnectionOrder[sourceNetworkId][targetDeviceId] = timestamp;
  } else if (!sourceNetworkId && targetNetworkId) {
    // Scenario 4: Target has network, source doesn't → add source to target's network
    const sourceDevice = data.devices.find((d) => d.id === sourceDeviceId);
    if (!sourceDevice) return null;
    if (!sourceDevice.ports) sourceDevice.ports = [];
    sourceDevice.ports.push({ port: sourcePort, network: targetNetworkId });

    if (!newConnectionOrder[targetNetworkId]) newConnectionOrder[targetNetworkId] = {};
    newConnectionOrder[targetNetworkId][sourceDeviceId] = timestamp;
  } else {
    // Scenario 5: Different networks → merge source into target
    const sourceDevice = data.devices.find((d) => d.id === sourceDeviceId);
    if (!sourceDevice) return null;
    if (!sourceDevice.ports) sourceDevice.ports = [];

    sourceDevice.ports = sourceDevice.ports.filter((p) => !(p.port === sourcePort && p.network === sourceNetworkId));
    sourceDevice.ports.push({ port: sourcePort, network: targetNetworkId });

    for (const device of data.devices) {
      if (device.id === sourceDeviceId) continue;
      if (!device.ports) continue;
      const hasSourceNet = device.ports.some((p) => p.network === sourceNetworkId);
      if (!hasSourceNet) continue;

      device.ports = device.ports.map((p) => (p.network === sourceNetworkId ? { ...p, network: targetNetworkId } : p));
    }

    const sourceOrder = newConnectionOrder[sourceNetworkId] || {};
    const targetOrder = newConnectionOrder[targetNetworkId] || {};

    targetOrder[sourceDeviceId] = timestamp;

    for (const [devId, ts] of Object.entries(sourceOrder)) {
      if (Number(devId) === sourceDeviceId) continue;
      if (targetOrder[Number(devId)] === undefined) {
        targetOrder[Number(devId)] = ts;
      }
    }

    newConnectionOrder[targetNetworkId] = targetOrder;
    delete newConnectionOrder[sourceNetworkId];

    const devicesStillOnSource = data.devices.filter((d) => d.ports?.some((p) => p.network === sourceNetworkId));
    if (devicesStillOnSource.length === 0) {
      data.networks = data.networks.filter((n) => n.id !== sourceNetworkId);
    }
  }

  cleanupEmptyNetworks(data, newConnectionOrder);
  return { data, connectionOrder: newConnectionOrder };
}

/**
 * Edge data needed for chain connectivity check.
 */
export interface ChainEdgeData {
  networkId: string;
  sourceDeviceId: number;
  targetDeviceId: number;
}

/**
 * Find connected components using actual edge topology.
 * Adjacency is derived from the edges the user created, not from sorting.
 */
export function findChainConnectedComponents(data: NetworkData, networkId: string, edges: ChainEdgeData[]): number[][] {
  const devicesOnNetwork = data.devices.filter((d) => d.ports?.some((p) => p.network === networkId));
  const deviceIds = new Set(devicesOnNetwork.map((d) => d.id));

  if (devicesOnNetwork.length === 0) return [];
  if (devicesOnNetwork.length === 1) return [[devicesOnNetwork[0].id]];

  // Build adjacency from actual edges on this network
  const adjacency = new Map<number, Set<number>>();
  for (const dev of devicesOnNetwork) {
    adjacency.set(dev.id, new Set());
  }

  const networkEdges = edges.filter(
    (e) => e.networkId === networkId && deviceIds.has(e.sourceDeviceId) && deviceIds.has(e.targetDeviceId),
  );

  for (const edge of networkEdges) {
    adjacency.get(edge.sourceDeviceId)?.add(edge.targetDeviceId);
    adjacency.get(edge.targetDeviceId)?.add(edge.sourceDeviceId);
  }

  // BFS
  const visited = new Set<number>();
  const components: number[][] = [];

  for (const dev of devicesOnNetwork) {
    if (visited.has(dev.id)) continue;
    const component: number[] = [];
    const queue = [dev.id];
    while (queue.length > 0) {
      const current = queue.shift();
      if (current === undefined || visited.has(current)) continue;
      visited.add(current);
      component.push(current);
      for (const neighbor of adjacency.get(current) || []) {
        if (!visited.has(neighbor)) queue.push(neighbor);
      }
    }
    components.push(component);
  }

  return components;
}

/**
 * Disconnect a chain edge.
 * Removes the SOURCE device's port (the one whose port the user grabbed first).
 * If chain breaks into segments, splits into separate networks.
 */
export function disconnectEdgeLogic(
  data: NetworkData,
  connectionOrder: ConnectionOrderEntry,
  networkId: string,
  sourceDeviceId: number,
  sourcePort: string,
  _targetDeviceId: number,
  _targetPort: string,
  edges: ChainEdgeData[],
): NetworkLogicResult {
  const newConnectionOrder: ConnectionOrderEntry = JSON.parse(JSON.stringify(connectionOrder));

  // Remove only the SOURCE device's specific port from the network
  const sourceDevice = data.devices.find((d) => d.id === sourceDeviceId);
  if (sourceDevice?.ports) {
    sourceDevice.ports = sourceDevice.ports.filter((p) => !(p.port === sourcePort && p.network === networkId));
  }

  // Check if any devices still reference this network
  const devicesOnNetwork = data.devices.filter((d) => d.ports?.some((p) => p.network === networkId));

  if (devicesOnNetwork.length === 0) {
    // No devices left — remove the network entirely
    data.networks = data.networks.filter((n) => n.id !== networkId);
    delete newConnectionOrder[networkId];
  } else if (devicesOnNetwork.length > 1) {
    // Check chain connectivity — if chain is broken, split the network
    const components = findChainConnectedComponents(data, networkId, edges);
    if (components.length > 1) {
      const networkType = data.networks.find((n) => n.id === networkId)?.type || "data";
      const oldOrder = newConnectionOrder[networkId] || {};

      // First component keeps the original network ID
      const firstComponentDevices = new Set(components[0]);
      newConnectionOrder[networkId] = {};
      for (const [devId, ts] of Object.entries(oldOrder)) {
        if (firstComponentDevices.has(Number(devId))) {
          newConnectionOrder[networkId][Number(devId)] = ts;
        }
      }

      // Additional components get new networks
      for (let i = 1; i < components.length; i++) {
        const existingIds = data.networks.map((n) => n.id);
        const newNetworkId = nextNetworkId(existingIds);
        data.networks.push({ id: newNetworkId, type: networkType });

        newConnectionOrder[newNetworkId] = {};
        for (const deviceId of components[i]) {
          const device = data.devices.find((d) => d.id === deviceId);
          if (device?.ports) {
            device.ports = device.ports.map((p) => (p.network === networkId ? { ...p, network: newNetworkId } : p));
          }
          if (oldOrder[deviceId] !== undefined) {
            newConnectionOrder[newNetworkId][deviceId] = oldOrder[deviceId];
          }
        }
      }
    }
  }

  cleanupEmptyNetworks(data, newConnectionOrder);
  return { data, connectionOrder: newConnectionOrder };
}
