export interface DevicePluginPropSnapshot {
  name: string;
  code: number;
  value: number | undefined;
  canRead: boolean;
  canWrite: boolean;
}

export interface DevicePluginItemSnapshot {
  hash: number;
  count: number;
  props: Record<string, number>;
  reagents: Record<string, number>;
}

export interface DevicePluginSlotSnapshot {
  index: number;
  item: DevicePluginItemSnapshot | null;
}

export interface DevicePluginNetworkSnapshot {
  id: string;
  type: string;
  channels: Record<string, number>;
  devices: Array<{ id: number; hash: number; name: string; prefabName: string }>;
}

export interface DevicePluginDeviceSnapshot {
  id: number;
  hash: number;
  name: string;
  prefabName: string;
  hasProps: boolean;
  hasSlots: boolean;
  hasMemory: boolean;
  hasReagents: boolean;
  memoryCapacity: number;
  props: DevicePluginPropSnapshot[];
  slots: DevicePluginSlotSnapshot[];
  memory: number[];
  reagents: Array<{ hash: number; name: string; count: number }>;
  ports: string[];
  defaultNetworkId?: string;
  networks: DevicePluginNetworkSnapshot[];
}

export type DevicePluginCommand =
  | { type: "prop"; prop: string | number; value: number; force: boolean }
  | { type: "slotSet"; index: number; item: DevicePluginItemSnapshot | null; force: boolean }
  | { type: "memorySet"; index: number; value: number }
  | { type: "memoryDelete"; index: number }
  | { type: "memoryPush"; value: number }
  | { type: "memoryPop" }
  | { type: "memoryReset" }
  | { type: "reagentSet"; hash: number; count: number }
  | { type: "networkSet"; networkId: string; channel: number; value: number };

export interface DevicePluginWorkerTick {
  bindingId: number;
  device: DevicePluginDeviceSnapshot;
  now: number;
  deltaMs: number;
  tick: number;
}
