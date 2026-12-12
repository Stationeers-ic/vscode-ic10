import { describe, expect, test } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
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
});
