import type { Device } from "@stationeers-ic/ic10";
import { ItemEntity, Items, Logics, LogicSlot, Reagents } from "@stationeers-ic/ic10";

import type {
  DevicePluginCommand,
  DevicePluginDeviceSnapshot,
  DevicePluginItemSnapshot,
  DevicePluginNetworkSnapshot,
} from "./device-plugin-protocol";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function pluginNumber(value: unknown, label: string): number {
  assert(typeof value === "number", `${label} must be a number`);
  return value;
}

function pluginIndex(value: unknown, label: string): number {
  assert(Number.isInteger(value) && (value as number) >= 0, `${label} must be a non-negative integer`);
  return value as number;
}

function itemSnapshot(item: ItemEntity | null): DevicePluginItemSnapshot | null {
  if (!item) return null;
  const props: Record<string, number> = {};
  for (const [name, code] of LogicSlot) {
    const value = item.getProp(code);
    if (value === 0) continue;
    props[name] = value;
    props[String(code)] = value;
  }
  props.Quantity = item.count;
  return { hash: item.hash, count: item.count, props, reagents: Object.fromEntries(item.getReagents()) };
}

function networkSnapshot(network: Device["network"]): DevicePluginNetworkSnapshot {
  return {
    id: network.id,
    type: network.type,
    channels: Object.fromEntries(network.chanels),
    devices: Array.from(network.devices, (device) => ({
      id: device.id,
      hash: device.hash,
      name: device.name.toString(),
      prefabName: device.rawData.PrefabName ?? "",
    })),
  };
}

export function createDevicePluginSnapshot(device: Device): DevicePluginDeviceSnapshot {
  const props = new Map<
    string,
    { name: string; code: number; value: number | undefined; canRead: boolean; canWrite: boolean }
  >();
  if (device.hasProps) {
    for (const logic of device.rawData.logics ?? []) {
      const code = Logics.getByKey(logic.name as any);
      if (code === undefined) continue;
      props.set(logic.name, {
        name: logic.name,
        code,
        value: device.props!.forceRead(logic.name),
        canRead: device.props!.canLoad(logic.name),
        canWrite: device.props!.canStore(logic.name),
      });
    }
    for (const entry of device.props!) {
      props.set(entry.logicName, {
        name: entry.logicName,
        code: entry.logicCode,
        value: entry.value,
        canRead: entry.canRead,
        canWrite: entry.canWrite,
      });
    }
  }

  const networks = new Map<string, DevicePluginNetworkSnapshot>();
  for (const { network } of device.ports) networks.set(network.id, networkSnapshot(network));
  let defaultNetworkId: string | undefined;
  try {
    defaultNetworkId = device.network.id;
    if (!networks.has(defaultNetworkId)) networks.set(defaultNetworkId, networkSnapshot(device.network));
  } catch {
    defaultNetworkId = undefined;
  }

  return {
    id: device.id,
    hash: device.hash,
    name: device.name.toString(),
    prefabName: device.rawData.PrefabName ?? "",
    hasProps: device.hasProps,
    hasSlots: device.hasSlots,
    hasMemory: device.hasMemory,
    hasReagents: device.hasReagents,
    memoryCapacity: device.rawData.memorySize ?? 512,
    props: Array.from(props.values()),
    slots: device.hasSlots
      ? Array.from(device.slots!, ([index, slot]) => ({ index, item: itemSnapshot(slot.getItem()) }))
      : [],
    memory: device.hasMemory ? device.memory!.toArray() : [],
    reagents: device.hasReagents
      ? Array.from(device.reagents!, (reagent) => ({ hash: reagent.hash, name: reagent.name, count: reagent.count }))
      : [],
    ports: Array.from(device.ports.getAllPorts().keys(), String),
    defaultNetworkId,
    networks: Array.from(networks.values()),
  };
}

function validatedItem(value: unknown): DevicePluginItemSnapshot | null {
  if (value === null) return null;
  assert(value && typeof value === "object", "Slot item must be an object or null");
  const item = value as DevicePluginItemSnapshot;
  assert(Items.hasKey(item.hash), `Unknown item hash ${item.hash}`);
  assert(Number.isFinite(item.count) && item.count >= 0, "Item count must be finite and non-negative");
  assert(item.props && typeof item.props === "object" && !Array.isArray(item.props), "Item props must be an object");
  for (const [prop, propValue] of Object.entries(item.props)) {
    const numeric = /^-?\d+$/.test(prop) ? Number(prop) : prop;
    assert(
      typeof numeric === "number" ? LogicSlot.hasValue(numeric) : LogicSlot.hasKey(numeric),
      `Unknown item property ${prop}`,
    );
    pluginNumber(propValue, `Item property ${prop}`);
  }
  assert(
    item.reagents && typeof item.reagents === "object" && !Array.isArray(item.reagents),
    "Item reagents must be an object",
  );
  for (const [hash, amount] of Object.entries(item.reagents)) {
    assert(/^-?\d+$/.test(hash) && Reagents.hasKey(Number(hash)), `Unknown item reagent ${hash}`);
    assert(Number.isFinite(amount) && amount >= 0, `Invalid amount for item reagent ${hash}`);
  }
  return item;
}

export function applyDevicePluginCommands(device: Device, commands: DevicePluginCommand[]): void {
  assert(Array.isArray(commands) && commands.length <= 1000, "Plugin returned an invalid command list");
  for (const command of commands) {
    assert(command && typeof command === "object", "Invalid plugin command");
    switch (command.type) {
      case "prop": {
        assert(device.hasProps, "Device has no properties");
        assert(
          (typeof command.prop === "string" && command.prop.length <= 100) || typeof command.prop === "number",
          "Invalid device property",
        );
        const value = pluginNumber(command.value, "Device property");
        if (command.force === true) device.props!.forceWrite(command.prop, value);
        else device.props!.write(command.prop, value);
        break;
      }
      case "slotSet": {
        assert(device.hasSlots, "Device has no slots");
        const slot = device.slots!.getSlot(pluginIndex(command.index, "Slot index"));
        assert(slot, `Unknown slot ${command.index}`);
        const data = validatedItem(command.item);
        if (data === null) {
          slot.removeItem();
          break;
        }
        if (slot.hasItem() && command.force !== true) throw new Error("Slot is not empty");
        const item = new ItemEntity(data.hash, data.count);
        for (const [prop, value] of Object.entries(data.props)) {
          const key = /^-?\d+$/.test(prop) ? Number(prop) : prop;
          item.setProp(key, value);
        }
        for (const [hash, amount] of Object.entries(data.reagents)) item.setReagent(Number(hash), amount);
        slot.putItem(item, true);
        break;
      }
      case "memorySet": {
        assert(device.hasMemory, "Device has no memory");
        const index = pluginIndex(command.index, "Memory index");
        assert(index < (device.rawData.memorySize ?? 512), "Memory index is out of bounds");
        device.memory!.set(index, pluginNumber(command.value, "Memory value"));
        break;
      }
      case "memoryDelete": {
        assert(device.hasMemory, "Device has no memory");
        const index = pluginIndex(command.index, "Memory index");
        assert(index < (device.rawData.memorySize ?? 512), "Memory index is out of bounds");
        device.memory!.delete(index);
        break;
      }
      case "memoryPush":
        assert(device.hasMemory, "Device has no memory");
        device.memory!.push(pluginNumber(command.value, "Memory value"));
        break;
      case "memoryPop":
        assert(device.hasMemory, "Device has no memory");
        device.memory!.pop();
        break;
      case "memoryReset":
        assert(device.hasMemory, "Device has no memory");
        device.memory!.reset();
        break;
      case "reagentSet": {
        assert(device.hasReagents, "Device has no reagents");
        const hash = pluginNumber(command.hash, "Reagent hash");
        assert(Number.isInteger(hash), "Reagent hash must be an integer");
        assert(Reagents.hasKey(hash), `Unknown reagent hash ${hash}`);
        const count = pluginNumber(command.count, "Reagent amount");
        assert(Number.isFinite(count) && count >= 0, "Reagent amount must be finite and non-negative");
        device.reagents!.set(hash, count);
        break;
      }
      case "networkSet": {
        const channel = pluginIndex(command.channel, "Network channel");
        assert(channel <= 7, "Network channel must be between 0 and 7");
        assert(typeof command.networkId === "string", "Invalid network ID");
        const networks = new Map<string, Device["network"]>();
        for (const { network } of device.ports) networks.set(network.id, network);
        const network = networks.get(command.networkId);
        assert(network, `Device is not connected to network ${command.networkId}`);
        network.chanels.set(channel, pluginNumber(command.value, "Network channel value"));
        break;
      }
      default:
        throw new Error("Unknown plugin command");
    }
  }
}
