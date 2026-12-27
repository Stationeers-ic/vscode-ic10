import type {
  DevicePluginCommand,
  DevicePluginDeviceSnapshot,
  DevicePluginItemSnapshot,
  DevicePluginNetworkSnapshot,
  DevicePluginSlotSnapshot,
} from "./device-plugin-protocol";

export function devicePluginFacadeFactory(
  snapshot: DevicePluginDeviceSnapshot,
  commands: DevicePluginCommand[],
  itemHashes: Record<string, number>,
  now: number,
  deltaMs: number,
  tick: number,
) {
  const record = (command: DevicePluginCommand) => {
    if (commands.length >= 1000) throw new Error("Plugin command limit exceeded");
    commands.push(command);
  };
  const number = (value: unknown, label: string): number => {
    if (typeof value !== "number") throw new Error(`${label} must be a number`);
    return value;
  };
  const index = (value: unknown, label: string): number => {
    if (!Number.isInteger(value) || (value as number) < 0) throw new Error(`${label} must be a non-negative integer`);
    return value as number;
  };
  const count = (value: unknown): number => {
    const result = number(value, "Item count");
    if (!Number.isFinite(result) || result < 0) throw new Error("Item count must be finite and non-negative");
    return result;
  };
  const copyItem = (item: DevicePluginItemSnapshot | null): DevicePluginItemSnapshot | null => {
    if (!item) return null;
    return { hash: item.hash, count: item.count, props: { ...item.props }, reagents: { ...item.reagents } };
  };
  const normalizeItem = (value: any): DevicePluginItemSnapshot => {
    if (!value || typeof value !== "object") throw new Error("Item must be an object");
    const data = typeof value.__snapshot === "function" ? value.__snapshot() : value;
    const result = {
      hash: (() => {
        const hash = number(data.hash, "Item hash");
        if (!Number.isInteger(hash)) throw new Error("Item hash must be an integer");
        return hash;
      })(),
      count: count(data.count),
      props: { ...(data.props ?? {}) },
      reagents: { ...(data.reagents ?? {}) },
    };
    for (const [key, prop] of Object.entries(result.props)) result.props[key] = number(prop, `Item property ${key}`);
    for (const [hash, amount] of Object.entries(result.reagents)) {
      if (typeof amount !== "number" || !Number.isFinite(amount) || amount < 0) {
        throw new Error(`Invalid reagent amount ${hash}`);
      }
    }
    return result;
  };
  const makeItemApi = (state: DevicePluginItemSnapshot, changed: () => void) => ({
    get hash() {
      return state.hash;
    },
    get count() {
      return state.count;
    },
    set count(value: number) {
      state.count = count(value);
      state.props.Quantity = state.count;
      changed();
    },
    getProp(prop: string | number) {
      return state.props[String(prop)] ?? 0;
    },
    setProp(prop: string | number, value: number) {
      state.props[String(prop)] = number(value, "Item property");
      changed();
    },
    getReagent(hash: number) {
      return state.reagents[String(hash)] ?? 0;
    },
    setReagent(hash: number, amount: number) {
      if (!Number.isFinite(amount) || amount < 0) throw new Error("Reagent amount must be finite and non-negative");
      if (amount === 0) delete state.reagents[String(hash)];
      else state.reagents[String(hash)] = amount;
      changed();
    },
    getReagents() {
      return { ...state.reagents };
    },
    __snapshot() {
      return copyItem(state);
    },
  });
  const slotApis = new Map<number, any>();
  const makeSlotApi = (state: DevicePluginSlotSnapshot) => {
    const emit = (force = true) => record({ type: "slotSet", index: state.index, item: copyItem(state.item), force });
    const api: any = {
      get slot() {
        return { SlotIndex: state.index };
      },
      hasItem() {
        return state.item !== null;
      },
      getItem() {
        return state.item ? makeItemApi(state.item, () => emit()) : null;
      },
      putItem(item: unknown, force = false) {
        if (state.item && !force) throw new Error("Slot is not empty");
        state.item = normalizeItem(item);
        emit(force);
      },
      addItem(amount = 1) {
        if (!state.item) throw new Error("Cannot add an item to an empty slot");
        state.item.count = count(state.item.count + number(amount, "Item amount"));
        state.item.props.Quantity = state.item.count;
        emit();
      },
      removeItem(amount = -1) {
        if (!state.item) return;
        if (amount < 0) state.item = null;
        else {
          state.item.count -= number(amount, "Item amount");
          if (state.item.count <= 0) state.item = null;
          else state.item.props.Quantity = state.item.count;
        }
        emit();
      },
      moveItem(target: any) {
        if (!state.item || !target || typeof target.putItem !== "function") return;
        const item = copyItem(state.item);
        target.putItem(item);
        state.item = null;
        emit();
      },
      getProp(prop: string | number) {
        return state.item?.props[String(prop)] ?? 0;
      },
      setProp(prop: string | number, value: number) {
        if (!state.item) throw new Error("Cannot set a property on an empty slot");
        state.item.props[String(prop)] = number(value, "Slot property");
        emit();
      },
      __snapshot() {
        return copyItem(state.item);
      },
    };
    slotApis.set(state.index, api);
    return api;
  };
  for (const slot of snapshot.slots) makeSlotApi(slot);

  const props = snapshot.hasProps
    ? {
        forceRead(prop: string | number) {
          const entry = snapshot.props.find((candidate) => candidate.name === String(prop) || candidate.code === prop);
          return entry ? (entry.value ?? 0) : undefined;
        },
        forceWrite(prop: string | number, value: number) {
          const entry = snapshot.props.find((candidate) => candidate.name === String(prop) || candidate.code === prop);
          if (!entry) throw new Error(`Unknown device property ${String(prop)}`);
          entry.value = number(value, "Device property");
          record({ type: "prop", prop, value: entry.value, force: true });
        },
        read(prop: string | number) {
          const entry = snapshot.props.find((candidate) => candidate.name === String(prop) || candidate.code === prop);
          return entry?.canRead ? (entry.value ?? 0) : 0;
        },
        write(prop: string | number, value: number) {
          const entry = snapshot.props.find((candidate) => candidate.name === String(prop) || candidate.code === prop);
          if (!entry?.canWrite) throw new Error(`Device property ${String(prop)} is not writable`);
          entry.value = number(value, "Device property");
          record({ type: "prop", prop, value: entry.value, force: false });
        },
        canLoad(prop: string | number) {
          return snapshot.props.some((entry) => (entry.name === String(prop) || entry.code === prop) && entry.canRead);
        },
        canStore(prop: string | number) {
          return snapshot.props.some((entry) => (entry.name === String(prop) || entry.code === prop) && entry.canWrite);
        },
        *[Symbol.iterator]() {
          for (const entry of snapshot.props) {
            yield {
              logicName: entry.name,
              logicCode: entry.code,
              canRead: entry.canRead,
              canWrite: entry.canWrite,
              value: entry.value,
            };
          }
        },
      }
    : undefined;

  const memoryValues = snapshot.memory.slice();
  const memory = snapshot.hasMemory
    ? {
        get(indexValue: number) {
          return memoryValues[index(indexValue, "Memory index")] ?? 0;
        },
        set(indexValue: number, value: number) {
          const target = index(indexValue, "Memory index");
          if (target >= snapshot.memoryCapacity) throw new Error("Memory index is out of bounds");
          const next = number(value, "Memory value");
          memoryValues[target] = next;
          record({ type: "memorySet", index: target, value: next });
        },
        delete(indexValue: number) {
          const target = index(indexValue, "Memory index");
          delete memoryValues[target];
          record({ type: "memoryDelete", index: target });
        },
        push(value: number) {
          const next = number(value, "Memory value");
          if (memoryValues.length >= snapshot.memoryCapacity) throw new Error("Memory is full");
          memoryValues.push(next);
          record({ type: "memoryPush", value: next });
        },
        pop() {
          const value = memoryValues.length > 0 ? (memoryValues.pop() ?? 0) : 0;
          record({ type: "memoryPop" });
          return value;
        },
        reset() {
          memoryValues.length = 0;
          record({ type: "memoryReset" });
        },
        get length() {
          return memoryValues.length;
        },
        toArray() {
          return memoryValues.slice();
        },
      }
    : undefined;

  const reagentValues = new Map(snapshot.reagents.map((entry) => [entry.hash, entry]));
  const reagents = snapshot.hasReagents
    ? {
        get(hash: number) {
          return reagentValues.get(hash)?.count ?? 0;
        },
        set(hash: number, value: number) {
          const reagentHash = number(hash, "Reagent hash");
          if (!Number.isInteger(reagentHash)) throw new Error("Reagent hash must be an integer");
          const amount = number(value, "Reagent amount");
          const current = reagentValues.get(reagentHash);
          reagentValues.set(reagentHash, {
            hash: reagentHash,
            name: current?.name ?? String(reagentHash),
            count: amount,
          });
          record({ type: "reagentSet", hash: reagentHash, count: amount });
        },
        *[Symbol.iterator]() {
          for (const entry of reagentValues.values()) if (entry.count > 0) yield { ...entry };
        },
      }
    : undefined;

  const makeNetwork = (network: DevicePluginNetworkSnapshot): any => ({
    id: network.id,
    type: network.type,
    devices: network.devices.map((device) => ({ ...device })),
    chanels: {
      get(channel: number) {
        return network.channels[String(channel)] ?? 0;
      },
      set(channel: number, value: number) {
        const target = index(channel, "Network channel");
        if (target > 7) throw new Error("Network channel must be between 0 and 7");
        const next = number(value, "Network channel value");
        network.channels[String(target)] = next;
        record({ type: "networkSet", networkId: network.id, channel: target, value: next });
        return this;
      },
      has(channel: number) {
        return Object.hasOwn(network.channels, String(channel));
      },
      *[Symbol.iterator]() {
        for (const [channel, value] of Object.entries(network.channels)) yield [Number(channel), value];
      },
    },
    deviceById(id: number) {
      return network.devices.find((device) => device.id === id);
    },
    devicesByHash(hash: number) {
      return network.devices.filter((device) => device.hash === hash);
    },
  });
  const networks = snapshot.networks.map(makeNetwork);
  const defaultNetwork = networks.find((network) => network.id === snapshot.defaultNetworkId);
  const device = {
    id: snapshot.id,
    hash: snapshot.hash,
    name: snapshot.name,
    prefabName: snapshot.prefabName,
    rawData: { PrefabName: snapshot.prefabName },
    hasProps: snapshot.hasProps,
    hasSlots: snapshot.hasSlots,
    hasMemory: snapshot.hasMemory,
    hasReagents: snapshot.hasReagents,
    props,
    memory,
    reagents,
    slots: snapshot.hasSlots
      ? {
          hasSlot(indexValue: number) {
            return slotApis.has(indexValue);
          },
          getSlot(indexValue: number) {
            return slotApis.get(indexValue);
          },
          *[Symbol.iterator]() {
            for (const entry of snapshot.slots) yield [entry.index, slotApis.get(entry.index)];
          },
        }
      : undefined,
    network: defaultNetwork,
    ports: {
      getNetwork() {
        return defaultNetwork;
      },
      getAllPorts() {
        return snapshot.ports.slice();
      },
    },
  };

  return {
    device,
    now,
    deltaMs,
    tick,
    createItem(itemName: string, amount = 1) {
      const hash = itemHashes[itemName];
      if (hash === undefined) throw new Error(`Unknown item ${itemName}`);
      const state = { hash, count: count(amount), props: { Quantity: count(amount) }, reagents: {} };
      return makeItemApi(state, () => {});
    },
  };
}
