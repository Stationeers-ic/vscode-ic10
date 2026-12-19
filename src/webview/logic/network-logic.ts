import { DevicePorts, type NetworkType } from "@stationeers-ic/ic10";

import type { ConnectionOrderEntry, ConnectionRecord } from "../meta";

export interface NetworkData {
  networks: Array<{ id: string; type: string }>;
  devices: Array<{
    id: number;
    ports?: Array<{ port: string; network: string }>;
    pins?: Array<{ pin: string; device: number }>;
  }>;
}

export interface NetworkLogicResult {
  data: NetworkData;
  connectionOrder: ConnectionOrderEntry;
  connections: ConnectionRecord[];
}

export type ChainEdgeData = ConnectionRecord;

function getCompatibleNetworkType(portA: string, portB: string): NetworkType | null {
  const typeA = DevicePorts.getPortTypes(portA as any);
  const typeB = DevicePorts.getPortTypes(portB as any);
  return typeA === typeB ? typeA : null;
}

function cloneConnections(connections: ConnectionRecord[]): ConnectionRecord[] {
  return connections.map((connection) => ({
    ...connection,
    source: { ...connection.source },
    target: { ...connection.target },
  }));
}

function findPortNetwork(data: NetworkData, deviceId: number, port: string): string | null {
  const device = data.devices.find((d) => d.id === deviceId);
  return device?.ports?.find((p) => p.port === port)?.network ?? null;
}

function setPortNetwork(data: NetworkData, deviceId: number, port: string, networkId: string | null): boolean {
  const device = data.devices.find((d) => d.id === deviceId);
  if (!device) return false;

  const ports = device.ports ?? [];
  const existing = ports.find((p) => p.port === port);
  if (existing) {
    if (networkId === null) {
      device.ports = ports.filter((p) => p !== existing);
    } else {
      existing.network = networkId;
    }
  } else if (networkId !== null) {
    ports.push({ port, network: networkId });
    device.ports = ports;
  }
  return true;
}

export function nextNetworkId(existingIds: string[]): string {
  let counter = 1;
  let id = `network${counter}`;
  while (existingIds.includes(id)) {
    counter++;
    id = `network${counter}`;
  }
  return id;
}

export function cleanupEmptyNetworks(
  data: NetworkData,
  connectionOrder: ConnectionOrderEntry,
  connections: ConnectionRecord[] = [],
  onlyNetworkIds?: ReadonlySet<string>,
): void {
  const usedNetworks = new Set<string>();
  for (const device of data.devices) {
    for (const port of device.ports ?? []) {
      usedNetworks.add(port.network);
    }
  }

  const removedIds = new Set(
    data.networks
      .filter((network) => !usedNetworks.has(network.id) && (!onlyNetworkIds || onlyNetworkIds.has(network.id)))
      .map((network) => network.id),
  );
  data.networks = data.networks.filter((network) => !removedIds.has(network.id));
  for (const id of removedIds) {
    delete connectionOrder[id];
  }
  for (let i = connections.length - 1; i >= 0; i--) {
    if (removedIds.has(connections[i].networkId)) connections.splice(i, 1);
  }
}

function getDefaultDataNetwork(device: NetworkData["devices"][number]): string | null {
  return device.ports?.find((port) => port.port === "Data Input")?.network ?? null;
}

export function cleanupInvalidPins(data: NetworkData): void {
  const devices = new Map(data.devices.map((device) => [device.id, device]));
  for (const housing of data.devices) {
    if (!housing.pins) continue;
    const housingNetwork = getDefaultDataNetwork(housing);
    const pins = housing.pins.filter((pin) => {
      const target = devices.get(pin.device);
      return housingNetwork !== null && target !== undefined && getDefaultDataNetwork(target) === housingNetwork;
    });
    housing.pins = pins.length > 0 ? pins : undefined;
  }
}

export function removeNetworkLogic(
  data: NetworkData,
  connectionOrder: ConnectionOrderEntry,
  connections: ConnectionRecord[],
  networkId: string,
): NetworkLogicResult {
  const newConnectionOrder = JSON.parse(JSON.stringify(connectionOrder));
  delete newConnectionOrder[networkId];
  const newConnections = connections.filter((connection) => connection.networkId !== networkId);

  data.networks = data.networks.filter((network) => network.id !== networkId);
  for (const device of data.devices) {
    device.ports = device.ports?.filter((port) => port.network !== networkId);
  }
  cleanupInvalidPins(data);

  return { data, connectionOrder: newConnectionOrder, connections: newConnections };
}

function sameConnection(connection: ConnectionRecord, other: ConnectionRecord): boolean {
  const direct =
    connection.source.deviceId === other.source.deviceId &&
    connection.source.port === other.source.port &&
    connection.target.deviceId === other.target.deviceId &&
    connection.target.port === other.target.port;
  const reverse =
    connection.source.deviceId === other.target.deviceId &&
    connection.source.port === other.target.port &&
    connection.target.deviceId === other.source.deviceId &&
    connection.target.port === other.source.port;
  return direct || reverse;
}

function matchesSelectedEdge(
  connection: ConnectionRecord,
  networkId: string,
  sourceDeviceId: number,
  sourcePort: string,
  targetDeviceId: number,
  targetPort: string,
): boolean {
  return sameConnection(connection, {
    networkId,
    source: { deviceId: sourceDeviceId, port: sourcePort },
    target: { deviceId: targetDeviceId, port: targetPort },
  });
}

export function findChainConnectedComponents(
  data: NetworkData,
  networkId: string,
  connections: ChainEdgeData[],
): number[][] {
  const devicesOnNetwork = data.devices.filter((device) => device.ports?.some((p) => p.network === networkId));
  const deviceIds = new Set(devicesOnNetwork.map((device) => device.id));
  const adjacency = new Map<number, Set<number>>();

  for (const id of deviceIds) adjacency.set(id, new Set());
  for (const connection of connections) {
    if (connection.networkId !== networkId) continue;
    const sourceId = connection.source.deviceId;
    const targetId = connection.target.deviceId;
    if (!deviceIds.has(sourceId) || !deviceIds.has(targetId)) continue;
    adjacency.get(sourceId)?.add(targetId);
    adjacency.get(targetId)?.add(sourceId);
  }

  const visited = new Set<number>();
  const components: number[][] = [];
  for (const device of devicesOnNetwork) {
    if (visited.has(device.id)) continue;
    const component: number[] = [];
    const queue = [device.id];
    visited.add(device.id);

    while (queue.length > 0) {
      const current = queue.shift();
      if (current === undefined) continue;
      component.push(current);
      for (const neighbor of adjacency.get(current) ?? []) {
        if (!visited.has(neighbor)) {
          visited.add(neighbor);
          queue.push(neighbor);
        }
      }
    }
    components.push(component);
  }
  return components;
}

export function splitDisconnectedNetwork(
  data: NetworkData,
  connectionOrder: ConnectionOrderEntry,
  connections: ConnectionRecord[],
  networkId: string,
): void {
  const components = findChainConnectedComponents(data, networkId, connections);
  if (components.length <= 1) return;

  const networkType = data.networks.find((network) => network.id === networkId)?.type ?? "data";
  const oldOrder = connectionOrder[networkId] ?? {};
  const firstComponent = new Set(components[0]);
  connectionOrder[networkId] = Object.fromEntries(
    Object.entries(oldOrder).filter(([deviceId]) => firstComponent.has(Number(deviceId))),
  );

  for (let i = 1; i < components.length; i++) {
    const componentIds = new Set(components[i]);
    const newNetworkId = nextNetworkId(data.networks.map((network) => network.id));
    data.networks.push({ id: newNetworkId, type: networkType });

    for (const device of data.devices) {
      if (!componentIds.has(device.id)) continue;
      for (const port of device.ports ?? []) {
        if (port.network === networkId) port.network = newNetworkId;
      }
    }
    for (const connection of connections) {
      if (connection.networkId === networkId && componentIds.has(connection.source.deviceId)) {
        connection.networkId = newNetworkId;
      }
    }

    connectionOrder[newNetworkId] = Object.fromEntries(
      Object.entries(oldOrder).filter(([deviceId]) => componentIds.has(Number(deviceId))),
    );
  }
}

export function connectPortsLogic(
  data: NetworkData,
  connectionOrder: ConnectionOrderEntry,
  connections: ConnectionRecord[],
  sourceDeviceId: number,
  sourcePort: string,
  targetDeviceId: number,
  targetPort: string,
): NetworkLogicResult | null {
  const networkType = getCompatibleNetworkType(sourcePort, targetPort);
  if (!networkType || sourceDeviceId === targetDeviceId) return null;

  const newConnectionOrder: ConnectionOrderEntry = JSON.parse(JSON.stringify(connectionOrder));
  const newConnections = cloneConnections(connections);
  const sourceNetworkId = findPortNetwork(data, sourceDeviceId, sourcePort);
  const targetNetworkId = findPortNetwork(data, targetDeviceId, targetPort);
  let networkId: string;

  if (!sourceNetworkId && !targetNetworkId) {
    networkId = nextNetworkId(data.networks.map((network) => network.id));
    data.networks.push({ id: networkId, type: networkType });
    setPortNetwork(data, sourceDeviceId, sourcePort, networkId);
    setPortNetwork(data, targetDeviceId, targetPort, networkId);
  } else if (sourceNetworkId && targetNetworkId && sourceNetworkId !== targetNetworkId) {
    networkId = targetNetworkId;
    for (const device of data.devices) {
      for (const port of device.ports ?? []) {
        if (port.network === sourceNetworkId) port.network = targetNetworkId;
      }
    }
    for (const connection of newConnections) {
      if (connection.networkId === sourceNetworkId) connection.networkId = targetNetworkId;
    }
    newConnectionOrder[targetNetworkId] = {
      ...(newConnectionOrder[sourceNetworkId] ?? {}),
      ...(newConnectionOrder[targetNetworkId] ?? {}),
    };
    delete newConnectionOrder[sourceNetworkId];
    data.networks = data.networks.filter((network) => network.id !== sourceNetworkId);
  } else {
    const existingNetworkId = sourceNetworkId ?? targetNetworkId;
    if (!existingNetworkId) return null;
    networkId = existingNetworkId;
    setPortNetwork(data, sourceDeviceId, sourcePort, networkId);
    setPortNetwork(data, targetDeviceId, targetPort, networkId);
  }

  const timestamp = Date.now();
  newConnectionOrder[networkId] ??= {};
  newConnectionOrder[networkId][sourceDeviceId] ??= timestamp;
  newConnectionOrder[networkId][targetDeviceId] ??= timestamp + 1;

  const newConnection: ConnectionRecord = {
    networkId,
    source: { deviceId: sourceDeviceId, port: sourcePort },
    target: { deviceId: targetDeviceId, port: targetPort },
  };
  if (!newConnections.some((connection) => sameConnection(connection, newConnection))) {
    newConnections.push(newConnection);
  }

  return { data, connectionOrder: newConnectionOrder, connections: newConnections };
}

export function disconnectEdgeLogic(
  data: NetworkData,
  connectionOrder: ConnectionOrderEntry,
  connections: ConnectionRecord[],
  networkId: string,
  sourceDeviceId: number,
  sourcePort: string,
  targetDeviceId: number,
  targetPort: string,
): NetworkLogicResult {
  const newConnectionOrder: ConnectionOrderEntry = JSON.parse(JSON.stringify(connectionOrder));
  const newConnections = connections.filter(
    (connection) => !matchesSelectedEdge(connection, networkId, sourceDeviceId, sourcePort, targetDeviceId, targetPort),
  );

  splitDisconnectedNetwork(data, newConnectionOrder, newConnections, networkId);
  cleanupEmptyNetworks(data, newConnectionOrder, newConnections, new Set([networkId]));
  cleanupInvalidPins(data);
  return { data, connectionOrder: newConnectionOrder, connections: newConnections };
}

export function disconnectPortLogic(
  data: NetworkData,
  connectionOrder: ConnectionOrderEntry,
  connections: ConnectionRecord[],
  deviceId: number,
  port: string,
): NetworkLogicResult {
  const networkId = findPortNetwork(data, deviceId, port);
  const newConnectionOrder: ConnectionOrderEntry = JSON.parse(JSON.stringify(connectionOrder));
  const newConnections = connections.filter(
    (connection) =>
      !(connection.source.deviceId === deviceId && connection.source.port === port) &&
      !(connection.target.deviceId === deviceId && connection.target.port === port),
  );
  setPortNetwork(data, deviceId, port, null);

  if (networkId) splitDisconnectedNetwork(data, newConnectionOrder, newConnections, networkId);
  cleanupEmptyNetworks(data, newConnectionOrder, newConnections, new Set(networkId ? [networkId] : []));
  return { data, connectionOrder: newConnectionOrder, connections: newConnections };
}

export interface EdgeSelection {
  networkId: string;
  sourceDeviceId: number;
  sourcePort: string;
  targetDeviceId: number;
  targetPort: string;
}

export function deleteSelectionLogic(
  data: NetworkData,
  connectionOrder: ConnectionOrderEntry,
  connections: ConnectionRecord[],
  deviceIds: number[],
  edges: EdgeSelection[],
): NetworkLogicResult {
  const removedDevices = new Set(deviceIds);
  const affectedNetworks = new Set(edges.map((edge) => edge.networkId));
  for (const device of data.devices) {
    if (removedDevices.has(device.id)) {
      for (const port of device.ports ?? []) affectedNetworks.add(port.network);
    }
  }

  const newConnectionOrder: ConnectionOrderEntry = JSON.parse(JSON.stringify(connectionOrder));
  for (const order of Object.values(newConnectionOrder)) {
    for (const id of removedDevices) delete order[id];
  }

  const newConnections = cloneConnections(connections).filter((connection) => {
    if (removedDevices.has(connection.source.deviceId) || removedDevices.has(connection.target.deviceId)) return false;
    return !edges.some((edge) =>
      matchesSelectedEdge(
        connection,
        edge.networkId,
        edge.sourceDeviceId,
        edge.sourcePort,
        edge.targetDeviceId,
        edge.targetPort,
      ),
    );
  });

  data.devices = data.devices.filter((device) => !removedDevices.has(device.id));
  for (const device of data.devices) {
    if (device.pins) device.pins = device.pins.filter((pin) => !removedDevices.has(pin.device));
  }

  for (const networkId of affectedNetworks) {
    if (data.networks.some((network) => network.id === networkId)) {
      splitDisconnectedNetwork(data, newConnectionOrder, newConnections, networkId);
    }
  }
  cleanupEmptyNetworks(data, newConnectionOrder, newConnections, affectedNetworks);
  cleanupInvalidPins(data);
  return { data, connectionOrder: newConnectionOrder, connections: newConnections };
}
