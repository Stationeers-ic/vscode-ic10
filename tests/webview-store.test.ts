import { describe, expect, test } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { Logics } from "@stationeers-ic/ic10";
import { IC10DebugSession } from "../src/debug/session";
import { useEditorStore } from "../src/webview/store";

function loadEnvironment() {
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
          pins: [{ pin: "d0", device: 2 }],
        },
        {
          id: 2,
          PrefabName: "StructureCapsuleTankGas",
          ports: [{ port: "default", network: "base" }],
        },
      ],
      networks: [{ id: "base", type: "data" }],
    }),
  );
}

describe("Webview editor store", () => {
  test("removes references to a deleted device without invalidating the environment", () => {
    loadEnvironment();

    useEditorStore.getState().removeDevice(2);

    const state = useEditorStore.getState();
    expect(state.error).toBeNull();
    expect(state.builder.Devices.has(2)).toBe(false);
    expect(state.builder.Devices.get(1)?.rawData.PrefabName).toBe("StructureCircuitHousingCompact");
    expect(state.builder.toData().devices[0]).not.toHaveProperty("pins");

    const saved = JSON.parse(state.getBuilderJson());
    expect(saved.chips).toEqual([{ id: 1, file: "main.ic10" }]);
  });

  test("detaches, reassigns and renames a chip while preserving its identity", () => {
    loadEnvironment();
    const store = useEditorStore.getState();

    store.assignChip(1, null);
    expect((useEditorStore.getState().builder.Devices.get(1) as any).chip).toBeUndefined();

    useEditorStore.getState().assignChip(1, 1);
    useEditorStore.getState().renameChipFile(1, "filtration.ic10");

    const state = useEditorStore.getState();
    const housing = state.builder.Devices.get(1) as any;
    expect(housing.chip.id).toBe(1);
    expect(housing.slots.getSlot(0).getItem()).toBe(housing.chip);

    const saved = JSON.parse(state.getBuilderJson());
    expect(saved.chips[0].file).toBe("filtration.ic10");
    expect(saved.chips[0]).not.toHaveProperty("code");
  });

  test("builds, reloads and debugs a pipe environment end to end", async () => {
    const store = useEditorStore.getState();
    store.setBuilderFromJson(
      JSON.stringify({ version: 1, chips: [], devices: [], networks: [{ id: "base", type: "data" }] }),
    );
    const { addDevice } = useEditorStore.getState();
    for (const PrefabName of [
      "StructureCapsuleTankGas",
      "StructureFiltration",
      "StructureCapsuleTankGas",
      "StructurePipeAnalysizer",
    ]) {
      addDevice({ PrefabName, connections: [] });
    }

    useEditorStore.getState().connectPorts(1, "Pipe Input", 2, "Pipe Input");
    useEditorStore.getState().connectPorts(2, "Pipe Output", 3, "Pipe Input");
    useEditorStore.getState().connectPorts(1, "Pipe Input", 4, "Pipe Input");
    useEditorStore.getState().setPortNetwork(1, "Data Input", "base");
    useEditorStore.getState().setPortNetwork(2, "Data Input", "base");

    let state = useEditorStore.getState();
    expect(state.error).toBeNull();
    expect(state.builder.Devices.get(4)?.ports.getNetwork("Pipe Input").id).toBe("network1");
    expect(state.builder.Devices.get(2)?.ports.getNetwork("Pipe Output").id).toBe("network2");
    expect(state.connections).toHaveLength(3);

    state.disconnectEdge("network2", 2, "Pipe Output", 3, "Pipe Input");
    state = useEditorStore.getState();
    expect(state.connections).toHaveLength(2);
    expect(state.builder.Devices.get(1)?.ports.getNetwork("Pipe Input").id).toBe("network1");
    expect(state.builder.Devices.get(4)?.ports.getNetwork("Pipe Input").id).toBe("network1");

    state.addChip();
    useEditorStore.getState().assignChip(2, 1);
    useEditorStore.getState().renameChipFile(1, "filtration.ic10");
    useEditorStore.getState().connectPin(2, 0, 1);

    const tank = useEditorStore.getState().builder.Devices.get(1)!;
    tank.props!.forceWrite("Pressure", 3000);
    tank.props!.forceWrite("RatioOxygen", 0.5);

    const saved = useEditorStore.getState().getBuilderJson();
    useEditorStore.getState().setBuilderFromJson(saved);
    state = useEditorStore.getState();
    expect(state.error).toBeNull();
    expect(state.builder.Devices.get(2)).toHaveProperty("chip.id", 1);
    expect(state.builder.Devices.get(1)?.props?.read("Pressure")).toBe(3000);
    expect(state.builder.Devices.get(1)?.props?.read("RatioOxygen")).toBe(0.5);

    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "ic10-editor-e2e-"));
    try {
      fs.writeFileSync(path.join(directory, "filtration.ic10"), "l r0 d0 Pressure\n");
      fs.writeFileSync(path.join(directory, "test.ic.json"), saved);
      const session = new IC10DebugSession();
      const result = await session.start(
        path.join(directory, "filtration.ic10"),
        path.join(directory, "test.ic.json"),
      );

      expect(result.errors).toEqual([]);
      expect(session.getMainChipId()).toBe(1);
      await session.step();
      expect(session.getRegisters(1).r0).toBe(3000);
    } finally {
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });

  test("loads, updates, clears and persists network channels", () => {
    const store = useEditorStore.getState();
    store.setBuilderFromJson(
      JSON.stringify({
        version: 1,
        chips: [],
        devices: [],
        networks: [
          {
            id: "base",
            type: "data",
            props: [
              { name: "Channel0", value: 42 },
              { name: "Channel7", value: -3 },
            ],
          },
        ],
      }),
    );

    let state = useEditorStore.getState();
    expect(state.builder.Networks.get("base")?.chanels.get(Logics.getByKey("Channel0")!)).toBe(42);
    const dirtyRevision = state.dirtyRevision;

    state.setNetworkChannel("base", 1, 123.5);
    state = useEditorStore.getState();
    expect(state.builder.Networks.get("base")?.chanels.get(Logics.getByKey("Channel1")!)).toBe(123.5);
    expect(state.dirtyRevision).toBe(dirtyRevision + 1);
    expect(JSON.parse(state.getBuilderJson()).networks[0].props).toEqual([
      { name: "Channel0", value: 42 },
      { name: "Channel1", value: 123.5 },
      { name: "Channel7", value: -3 },
    ]);

    state.setBuilderFromJson(state.getBuilderJson());
    useEditorStore.getState().setNetworkChannel("base", 0, null);
    state = useEditorStore.getState();
    expect(JSON.parse(state.getBuilderJson()).networks[0].props).toEqual([
      { name: "Channel1", value: 123.5 },
      { name: "Channel7", value: -3 },
    ]);

    state.setNetworkChannel("base", 1, null);
    state.setNetworkChannel("base", 7, null);
    expect(JSON.parse(useEditorStore.getState().getBuilderJson()).networks[0].props).toBeUndefined();
  });
});

describe("Webview editor issue #1 regressions", () => {
  const fixtures = path.join(__dirname, "..", "sampleWorkspace", "issue-1");

  function reset() {
    useEditorStore.getState().setBuilderFromJson(
      JSON.stringify({ version: 1, chips: [], devices: [], networks: [] }),
    );
    useEditorStore.setState({ dirtyRevision: 0, error: null });
  }

  test("assigns unique positions on sequential Add and does not dirty state on load", () => {
    reset();
    for (let i = 0; i < 6; i++) {
      useEditorStore.getState().addDevice({
        PrefabName: "StructureCapsuleTankGas",
        Title: "Capsule Tank Gas",
        connections: [],
      });
    }

    let state = useEditorStore.getState();
    expect(Object.keys(state.nodePositions)).toHaveLength(6);
    expect(new Set(Object.values(state.nodePositions).map((position) => `${position.x}:${position.y}`)).size).toBe(6);
    expect(state.builder.Devices.get(6)?.name.toString()).toBe("Capsule Tank Gas");
    expect(state.selectedNodeId).toBeNull();
    expect(state.lastAddedDeviceId).toBe(6);
    expect(state.dirtyRevision).toBe(6);

    const saved = state.getBuilderJson();
    const dirtyRevision = state.dirtyRevision;
    state.setBuilderFromJson(saved);
    state = useEditorStore.getState();
    expect(state.dirtyRevision).toBe(dirtyRevision);
    expect(Object.keys(state.nodePositions)).toHaveLength(6);
  });

  test("keeps batch deletion in the model after moving and reloading", () => {
    reset();
    for (let i = 0; i < 3; i++) {
      useEditorStore.getState().addDevice({ PrefabName: "StructureCapsuleTankGas", connections: [] });
    }
    useEditorStore.getState().connectPorts(1, "Pipe Input", 2, "Pipe Input");
    useEditorStore.getState().connectPorts(2, "Pipe Input", 3, "Pipe Input");

    useEditorStore.getState().deleteSelection([2], []);
    useEditorStore.getState().commitNodePositions({ 1: { x: 999, y: 999 } });
    let state = useEditorStore.getState();
    expect([...state.builder.Devices.keys()]).toEqual([1, 3]);
    expect(state.nodePositions[2]).toBeUndefined();
    expect(state.connections).toHaveLength(0);

    state.setBuilderFromJson(state.getBuilderJson());
    state = useEditorStore.getState();
    expect([...state.builder.Devices.keys()]).toEqual([1, 3]);
    expect(state.nodePositions[1]).toEqual({ x: 999, y: 999 });
  });

  test("loads and saves legacy topology without changing dirty revision on Undo", () => {
    reset();
    const original = fs.readFileSync(path.join(fixtures, "legacy", "legacy.ic.json"), "utf-8");
    useEditorStore.getState().setBuilderFromJson(original);
    let state = useEditorStore.getState();
    expect(state.connections).toHaveLength(2);
    expect(state.dirtyRevision).toBe(0);
    expect(state.builder.toData().devices.every((device) => device.ports?.[0]?.network === "network1")).toBe(true);

    const beforeEdit = state.getBuilderJson();
    state.renameDevice(2, "Temporary name");
    const dirtyAfterEdit = useEditorStore.getState().dirtyRevision;
    useEditorStore.getState().setBuilderFromJson(beforeEdit);
    state = useEditorStore.getState();
    expect(state.dirtyRevision).toBe(dirtyAfterEdit);
    expect(state.builder.Devices.get(2)?.name.toString()).toBe("Legacy tank B");
    expect(state.connections).toHaveLength(2);
    expect(state.builder.toData().devices.every((device) => device.ports?.[0]?.network === "network1")).toBe(true);
  });

  test("migrates the reported Filtration file and all analyzer overlays", () => {
    reset();
    const filtration = fs.readFileSync(
      path.join(fixtures, "filtration", "simplified_filtration.ic.json"),
      "utf-8",
    );
    useEditorStore.getState().setBuilderFromJson(filtration);
    let state = useEditorStore.getState();
    expect(state.connections).toHaveLength(3);
    expect(state.builder.Devices.get(1)?.slots?.getSlot(2)?.getItem()).toBe(
      (state.builder.Devices.get(1) as any).chip,
    );
    const saved = JSON.parse(state.getBuilderJson());
    expect(saved.devices[0].slots).toContainEqual({ index: 2, item: "ItemIntegratedCircuit10", amount: 1 });
    expect(saved.devices[0].slots).not.toContainEqual({ index: 0, item: "ItemIntegratedCircuit10", amount: 1 });

    const analyzers = fs.readFileSync(path.join(fixtures, "analyzers", "analyzers.ic.json"), "utf-8");
    state.setBuilderFromJson(analyzers);
    state = useEditorStore.getState();
    expect(state.error).toBeNull();
    expect(state.builder.Devices.get(3)?.ports.getNetwork("Pipe Liquid Input").id).toBe("liquid");
    expect(state.builder.Devices.get(4)?.ports.getNetwork("Power Input").id).toBe("power");
  });
});


test("updates the assigned chip's workspace file and reuses its chip entry", () => {
  loadEnvironment();
  useEditorStore.getState().setChipSourceFiles(["main.ic10", "scripts/other.ic"]);

  useEditorStore.getState().assignChipFile(1, "scripts/other.ic");
  let state = useEditorStore.getState();
  expect(state.error).toBeNull();
  expect((state.builder.Devices.get(1) as any).chip.id).toBe(1);
  expect(state.fileNames.get(1)).toBe("scripts/other.ic");
  expect(state.builder.Chips.size).toBe(1);

  useEditorStore.getState().assignChipFile(1, "main.ic10");
  state = useEditorStore.getState();
  expect((state.builder.Devices.get(1) as any).chip.id).toBe(1);
  expect(state.fileNames.get(1)).toBe("main.ic10");
  expect(state.builder.Chips.size).toBe(1);

  useEditorStore.getState().assignChipFile(1, "scripts/other.ic");
  state = useEditorStore.getState();
  expect(state.builder.Chips.size).toBe(1);
  const saved = JSON.parse(state.getBuilderJson());
  expect(saved.chips).toContainEqual({ id: 1, file: "scripts/other.ic" });
});

test("creates a chip entry when a workspace file is assigned to an empty housing", () => {
  loadEnvironment();
  useEditorStore.getState().assignChip(1, null);
  useEditorStore.getState().assignChipFile(1, "scripts/other.ic");

  const state = useEditorStore.getState();
  expect((state.builder.Devices.get(1) as any).chip.id).toBe(2);
  expect(state.fileNames.get(2)).toBe("scripts/other.ic");
  expect(state.builder.Chips.size).toBe(2);
});

test("persists only actual device property changes", () => {
  loadEnvironment();
  useEditorStore.getState().setSelectedNode("device-2");
  const initial = useEditorStore.getState();
  const initialJson = initial.getBuilderJson();
  const initialVersion = initial.version;
  const initialDirtyRevision = initial.dirtyRevision;

  useEditorStore.getState().setDeviceProperty(2, "Pressure", 3000);

  let state = useEditorStore.getState();
  expect(state.getBuilderJson()).not.toBe(initialJson);
  expect(state.version).toBe(initialVersion + 1);
  expect(state.dirtyRevision).toBe(initialDirtyRevision + 1);
  const saved = state.getBuilderJson();
  expect(JSON.parse(saved).devices.find((device: any) => device.id === 2).props).toEqual([
    { name: "Pressure", value: 3000 },
  ]);

  const dirtyRevision = state.dirtyRevision;
  useEditorStore.getState().setDeviceProperty(2, "Pressure", 3000);
  expect(useEditorStore.getState().dirtyRevision).toBe(dirtyRevision);

  useEditorStore.getState().setBuilderFromJson(saved);
  expect(useEditorStore.getState().builder.Devices.get(2)?.props?.forceRead("Pressure")).toBe(3000);
});

test("lbn resolves ReferenceId for a named StructureDigitalValve via store actions", async () => {
  useEditorStore.getState().setBuilderFromJson(
    JSON.stringify({ version: 1, chips: [], devices: [], networks: [{ id: "base", type: "data" }] }),
  );
  useEditorStore.setState({ dirtyRevision: 0 });

  useEditorStore.getState().addDevice({ PrefabName: "StructureCircuitHousingCompact", connections: [] });
  useEditorStore.getState().addDevice({ PrefabName: "StructureDigitalValve", Title: "Valve", connections: [] });
  useEditorStore.getState().addChip();
  useEditorStore.getState().assignChip(1, 1);
  useEditorStore.getState().setPortNetwork(1, "Data Input", "base");
  useEditorStore.getState().setPortNetwork(2, "Data Input", "base");
  useEditorStore.getState().renameDevice(2, "HotValve");

  const builder = useEditorStore.getState().builder;
  const valve = builder.Devices.get(2)!;
  expect(valve.id).toBe(2);
  expect(valve.props?.forceRead("ReferenceId")).toBe(valve.id);

  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "ic10-refid-e2e-"));
  try {
    const programPath = path.join(directory, "main.ic10");
    const envPath = path.join(directory, "test.ic.json");
    fs.writeFileSync(programPath, 'lbn r0 HASH("StructureDigitalValve") HASH("HotValve") ReferenceId Maximum\n');
    fs.writeFileSync(envPath, useEditorStore.getState().getBuilderJson());

    const session = new IC10DebugSession();
    const result = await session.start(programPath, envPath);
    expect(result.errors).toEqual([]);
    await session.step();
    expect(session.getRegisters(1).r0).toBe(valve.id);
    expect(session.getRegisters(1).r0).not.toBe(0);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

describe("Webview network deletion with housing pins", () => {
  function loadReportedEnvironment() {
    useEditorStore.getState().setBuilderFromJson(
      JSON.stringify({
        version: 1,
        chips: [{ id: 1, file: "main.ic10" }],
        devices: [
          {
            id: 1,
            PrefabName: "StructureCircuitHousingCompact",
            chip: 1,
            ports: [{ port: "Data Input", network: "base" }],
            pins: [{ pin: "d0", device: 2 }],
          },
          {
            id: 2,
            PrefabName: "StructureFiltration",
            ports: [{ port: "Data Input", network: "base" }],
            props: [{ name: "PressureInput", value: 200 }],
          },
          { id: 3, PrefabName: "StructureCapsuleTankGas" },
        ],
        networks: [{ id: "base", type: "data" }],
      }),
    );
    useEditorStore.setState({ dirtyRevision: 0, error: null });
  }

  test("removes the network, its connections and the now invalid pin", () => {
    loadReportedEnvironment();

    expect(useEditorStore.getState().removeNetwork("base")).toBe(true);

    const state = useEditorStore.getState();
    expect(state.error).toBeNull();
    expect(state.builder.Networks.size).toBe(0);
    expect(state.builder.Devices.size).toBe(3);
    expect(state.connections).toEqual([]);
    expect(state.builder.toData().devices[0].pins).toBeUndefined();

    state.setBuilderFromJson(state.getBuilderJson());
    expect(useEditorStore.getState().error).toBeNull();
    expect(useEditorStore.getState().builder.Devices.size).toBe(3);
  });

  test("disconnects only the selected port and cleans up its invalid pin", () => {
    loadReportedEnvironment();

    useEditorStore.getState().setPortNetwork(2, "Data Input", null);

    const state = useEditorStore.getState();
    expect(state.error).toBeNull();
    expect([...state.builder.Networks.keys()]).toEqual(["base"]);
    expect(state.builder.toData().devices[0].ports).toEqual([{ port: "Data Input", network: "base" }]);
    expect(state.builder.toData().devices[0].pins).toBeUndefined();
    expect(state.builder.toData().devices[1].ports).toBeUndefined();
    expect(state.builder.Devices.has(3)).toBe(true);
  });
});


describe("Webview device plugins", () => {
  test("adds, reorders and removes bindings without losing them on rebuild", () => {
    loadEnvironment();
    const dirtyRevision = useEditorStore.getState().dirtyRevision;

    useEditorStore.getState().setDevicePlugins(2, ["plugins/furnace.cjs", "plugins/telemetry.cjs"]);
    expect(useEditorStore.getState().dirtyRevision).toBeGreaterThan(dirtyRevision);

    useEditorStore.getState().assignChip(1, null);
    expect(useEditorStore.getState().builder.Devices.get(2)?.plugins).toEqual([
      "plugins/furnace.cjs",
      "plugins/telemetry.cjs",
    ]);

    useEditorStore.getState().setDevicePlugins(2, ["plugins/telemetry.cjs", "plugins/furnace.cjs"]);
    const saved = JSON.parse(useEditorStore.getState().getBuilderJson());
    expect(saved.devices.find((device: any) => device.id === 2).plugins).toEqual([
      "plugins/telemetry.cjs",
      "plugins/furnace.cjs",
    ]);

    useEditorStore.getState().setBuilderFromJson(JSON.stringify(saved));
    expect(useEditorStore.getState().builder.Devices.get(2)?.plugins).toEqual([
      "plugins/telemetry.cjs",
      "plugins/furnace.cjs",
    ]);

    useEditorStore.getState().setDevicePlugins(2, []);
    const removed = JSON.parse(useEditorStore.getState().getBuilderJson());
    expect(removed.devices.find((device: any) => device.id === 2)).not.toHaveProperty("plugins");
  });
});
