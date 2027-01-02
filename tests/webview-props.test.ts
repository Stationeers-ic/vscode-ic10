import { describe, expect, test } from "bun:test";
import { decodeMeta, encodeMeta } from "../src/webview/meta";
import { orderProperties, propertyHasData } from "../src/webview/logic/prop-order";
import { useEditorStore } from "../src/webview/store";

function encodeRaw(editor: unknown): string {
  return btoa(JSON.stringify({ editor }));
}

function resetStore() {
  useEditorStore.getState().setBuilderFromJson(
    JSON.stringify({
      version: 1,
      chips: [{ id: 1, file: "main.ic10" }],
      devices: [
        {
          id: 1,
          PrefabName: "StructureCircuitHousingCompact",
          chip: 1,
          ports: [{ port: "default", network: "base" }],
        },
        {
          id: 2,
          PrefabName: "StructureDigitalValve",
          ports: [{ port: "Data Input", network: "base" }],
        },
      ],
      networks: [{ id: "base", type: "data" }],
    }),
  );
  useEditorStore.setState({ dirtyRevision: 0, pinnedProps: {}, metaExtras: {}, chipPinAliases: {}, error: null });
}

describe("prop-order", () => {
  const logics = [{ name: "PrefabHash" }, { name: "On" }, { name: "Setting" }, { name: "Pressure" }, { name: "Ratio" }];

  test("puts pinned properties first, then populated above unpopulated, preserving relative order", () => {
    const currentProps = new Map<string, number>([
      ["PrefabHash", 12345],
      ["Pressure", 0],
    ]);
    const result = orderProperties(logics, {
      pinned: ["Ratio"],
      hasData: (name) => propertyHasData(currentProps, name),
    });

    expect(result.pinned.map((l) => l.name)).toEqual(["Ratio"]);
    expect(result.populated.map((l) => l.name)).toEqual(["Pressure"]);
    expect(result.unpopulated.map((l) => l.name)).toEqual(["PrefabHash", "On", "Setting"]);
  });

  test("treats explicit 0 as data but never PrefabHash from currentProps", () => {
    const currentProps = new Map<string, number>([
      ["PrefabHash", -100],
      ["Setting", 0],
    ]);
    expect(propertyHasData(currentProps, "Setting")).toBe(true);
    expect(propertyHasData(currentProps, "PrefabHash")).toBe(false);
    expect(propertyHasData(currentProps, "On")).toBe(false);
  });

  test("accepts ReadonlySet for pinned names", () => {
    const result = orderProperties(logics, {
      pinned: new Set(["On", "Pressure"]),
      hasData: () => false,
    });
    expect(result.pinned.map((l) => l.name)).toEqual(["On", "Pressure"]);
  });
});

describe("meta pinnedProps and extras", () => {
  test("round-trips pinnedProps and unknown editor extras with stable re-encoding", () => {
    const raw = encodeRaw({
      nodePositions: { 1: { x: 10, y: 20 } },
      connectionOrder: { base: { 1: 123 } },
      connections: [{ networkId: "base", source: { deviceId: 1, port: "a" }, target: { deviceId: 2, port: "b" } }],
      pinnedProps: { "2": ["On", "Pressure"] },
      customLayout: { zoom: 1.5 },
      futureFlag: true,
    });
    const decoded = decodeMeta(raw)!;
    expect(decoded.pinnedProps).toEqual({ "2": ["On", "Pressure"] });
    expect(decoded.customLayout).toEqual({ zoom: 1.5 });
    expect(decoded.futureFlag).toBe(true);

    const redecoded = decodeMeta(encodeMeta(decoded))!;
    expect(redecoded).toEqual(decoded);
    expect(redecoded.customLayout).toEqual({ zoom: 1.5 });
  });

  test("returns undefined for malformed base64 or JSON", () => {
    expect(decodeMeta("not valid base64!!!")).toBeUndefined();
    expect(decodeMeta(btoa("{broken json"))).toBeUndefined();
  });
});

describe("store pinned properties and pin aliases", () => {
  test("togglePinnedProperty bumps version and dirtyRevision, survives reload, and cleans up on delete", () => {
    resetStore();
    const before = useEditorStore.getState();

    before.togglePinnedProperty(2, "On");
    let state = useEditorStore.getState();
    expect(state.pinnedProps).toEqual({ "2": ["On"] });
    expect(state.version).toBe(before.version + 1);
    expect(state.dirtyRevision).toBe(before.dirtyRevision + 1);

    state.togglePinnedProperty(2, "Pressure");
    state.togglePinnedProperty(2, "On");
    expect(useEditorStore.getState().pinnedProps).toEqual({ "2": ["Pressure"] });

    const saved = useEditorStore.getState().getBuilderJson();
    const decodedMeta = decodeMeta(JSON.parse(saved).meta)!;
    expect(decodedMeta.pinnedProps).toEqual({ "2": ["Pressure"] });

    useEditorStore.getState().setBuilderFromJson(saved);
    state = useEditorStore.getState();
    expect(state.pinnedProps).toEqual({ "2": ["Pressure"] });
    expect(state.pinnedProps).not.toBe(before.pinnedProps);

    const dirtyBeforeDelete = state.dirtyRevision;
    state.deleteSelection([2], []);
    state = useEditorStore.getState();
    expect(state.pinnedProps).toEqual({});
    expect(state.dirtyRevision).toBe(dirtyBeforeDelete + 1);
    expect(JSON.parse(state.getBuilderJson()).devices.find((d: any) => d.id === 2)).toBeUndefined();
  });

  test("preserves unknown meta.editor keys through store load, structural edit and save", () => {
    resetStore();
    const initial = JSON.parse(useEditorStore.getState().getBuilderJson());
    initial.meta = encodeRaw({
      nodePositions: { 1: { x: 5, y: 6 } },
      connectionOrder: {},
      customMetaKey: { nested: [1, 2, 3] },
    });
    useEditorStore.getState().setBuilderFromJson(JSON.stringify(initial));
    useEditorStore.getState().togglePinnedProperty(2, "Setting");

    const saved = JSON.parse(useEditorStore.getState().getBuilderJson());
    const decoded = decodeMeta(saved.meta)!;
    expect(decoded.customMetaKey).toEqual({ nested: [1, 2, 3] });
    expect(decoded.pinnedProps).toEqual({ "2": ["Setting"] });
  });

  test("setChipPinAliases updates state and version without dirtying or serializing into JSON/meta", () => {
    resetStore();
    const before = useEditorStore.getState();
    const beforeJson = before.getBuilderJson();

    before.setChipPinAliases({ 1: { d0: ["ValveA"], d2: ["Pump"] } });
    const state = useEditorStore.getState();
    expect(state.chipPinAliases).toEqual({ 1: { d0: ["ValveA"], d2: ["Pump"] } });
    expect(state.version).toBe(before.version + 1);
    expect(state.dirtyRevision).toBe(before.dirtyRevision);
    expect(state.getBuilderJson()).toBe(beforeJson);

    state.setBuilderFromJson(beforeJson);
    expect(useEditorStore.getState().getBuilderJson()).toBe(beforeJson);
  });

  test("setDeviceProperty writes explicit 0 for unset property and no-ops on repeated 0", () => {
    resetStore();
    const initial = useEditorStore.getState();
    expect(initial.builder.Devices.get(2)?.props?.forceRead("On")).toBeUndefined();

    initial.setDeviceProperty(2, "On", 0);
    let state = useEditorStore.getState();
    expect(state.dirtyRevision).toBe(initial.dirtyRevision + 1);
    expect(state.builder.Devices.get(2)?.props?.forceRead("On")).toBe(0);
    const saved = state.getBuilderJson();
    expect(JSON.parse(saved).devices.find((d: any) => d.id === 2).props).toContainEqual({ name: "On", value: 0 });

    state.setDeviceProperty(2, "On", 0);
    state = useEditorStore.getState();
    expect(state.getBuilderJson()).toBe(saved);
    expect(state.dirtyRevision).toBe(initial.dirtyRevision + 1);
  });
});
