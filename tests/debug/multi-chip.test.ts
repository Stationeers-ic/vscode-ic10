import { describe, it, expect, beforeAll, afterAll } from "bun:test";
import * as fs from "node:fs";
import * as path from "node:path";
import { IC10DebugSession } from "../../src/debug/session";

describe("Multi-chip debug session", () => {
  const TMP_DIR = path.join(__dirname, ".tmp-multi-chip-test");

  function setupMultiChipEnv() {
    fs.mkdirSync(TMP_DIR, { recursive: true });

    const chip1Code = "move r0 42\nyield\nl r0 db Setting";
    const chip2Code = "move r1 100\nyield\nl r1 db Setting";

    fs.writeFileSync(path.join(TMP_DIR, "chip1.ic10"), chip1Code, "utf-8");
    fs.writeFileSync(path.join(TMP_DIR, "chip2.ic10"), chip2Code, "utf-8");
    fs.writeFileSync(
      path.join(TMP_DIR, "test-multi-chip.ic.json"),
      JSON.stringify({
        version: 1,
        chips: [
          { id: 1, file: "chip1.ic10" },
          { id: 2, file: "chip2.ic10" },
        ],
        devices: [
          {
            id: 1,
            PrefabName: "StructureCircuitHousingCompact",
            chip: 1,
            ports: [{ port: "default", network: "base" }],
            pins: [{ pin: "d1", device: 2 }],
          },
          {
            id: 2,
            PrefabName: "StructureCircuitHousingCompact",
            chip: 2,
            ports: [{ port: "default", network: "base" }],
          },
        ],
        networks: [
          { id: "base", type: "data", props: [{ name: "Channel1", value: 0 }] },
        ],
      }),
      "utf-8",
    );

    return {
      chip1Path: path.join(TMP_DIR, "chip1.ic10"),
      chip2Path: path.join(TMP_DIR, "chip2.ic10"),
      envPath: path.join(TMP_DIR, "test-multi-chip.ic.json"),
    };
  }

  function cleanup() {
    if (fs.existsSync(TMP_DIR)) {
      fs.rmSync(TMP_DIR, { recursive: true, force: true });
    }
  }

  beforeAll(() => {
    cleanup();
    setupMultiChipEnv();
  });

  afterAll(cleanup);

  it("should detect main chip from open file", async () => {
    const { chip1Path, envPath } = setupMultiChipEnv();
    const session = new IC10DebugSession();
    const result = await session.start(chip1Path, envPath);
    expect(result.errors).toHaveLength(0);
    expect(session.getMainChipId()).toBe(1);
  });

  it("should load all chips", async () => {
    const { chip1Path, envPath } = setupMultiChipEnv();
    const session = new IC10DebugSession();
    await session.start(chip1Path, envPath);
    expect(session.getChipIds()).toEqual([1, 2]);
  });

  it("should step all chips synchronously", async () => {
    const { chip1Path, envPath } = setupMultiChipEnv();
    const session = new IC10DebugSession();
    await session.start(chip1Path, envPath);

    const result = await session.step();
    expect(result).not.toBeNull();
    expect(result!.errors).toHaveLength(0);

    // Both chips should have advanced — verify registers changed
    const regs1 = session.getRegisters(1);
    const regs2 = session.getRegisters(2);
    expect(regs1.r0).toBe(42);
    expect(regs2.r1).toBe(100);
  });

  it("should show registers per chip", async () => {
    const { chip1Path, envPath } = setupMultiChipEnv();
    const session = new IC10DebugSession();
    await session.start(chip1Path, envPath);

    const regs1 = session.getRegisters(1);
    const regs2 = session.getRegisters(2);

    expect(regs1).toHaveProperty("r0");
    expect(regs1).toHaveProperty("r1");
    expect(regs2).toHaveProperty("r0");
    expect(regs2).toHaveProperty("r1");

    // Initial registers should be 0
    expect(regs1.r0).toBe(0);
    expect(regs2.r1).toBe(0);
  });

  it("should step through multi-line program with correct state", async () => {
    const { chip1Path, envPath } = setupMultiChipEnv();
    const session = new IC10DebugSession();
    await session.start(chip1Path, envPath);

    // Step 1: move r0 42 (chip1), move r1 100 (chip2)
    const s1 = await session.step();
    expect(s1).not.toBeNull();
    expect(s1!.errors).toHaveLength(0);
    expect(session.getRegisters(1).r0).toBe(42);
    expect(session.getRegisters(2).r1).toBe(100);

    // Step 2: yield (chip1), yield (chip2)
    const s2 = await session.step();
    expect(s2).not.toBeNull();
    expect(s2!.errors).toHaveLength(0);
    // After yield, registers unchanged
    expect(session.getRegisters(1).r0).toBe(42);
    expect(session.getRegisters(2).r1).toBe(100);
  });

  it("should show network props for a chip", async () => {
    const { chip1Path, envPath } = setupMultiChipEnv();
    const session = new IC10DebugSession();
    await session.start(chip1Path, envPath);

    const network = session.getNetworkProps(1);
    expect(network).toHaveProperty("base");
    expect(network.base).toHaveProperty("Channel1");
    expect(network.base!.Channel1).toBe(0);
  });

  it("should detect main chip as secondary when opening chip2", async () => {
    const { chip2Path, envPath } = setupMultiChipEnv();
    const session = new IC10DebugSession();
    const result = await session.start(chip2Path, envPath);
    expect(result.errors).toHaveLength(0);
    expect(session.getMainChipId()).toBe(2);
    expect(session.getChipIds()).toContain(1);
    expect(session.getChipIds()).toContain(2);
  });

  it("should handle continue until finish across chips", async () => {
    const { chip1Path, envPath } = setupMultiChipEnv();
    const session = new IC10DebugSession();
    await session.start(chip1Path, envPath);

    // Continue until finished
    let steps = 0;
    while (!session.isFinished()) {
      const result = await session.step();
      if (!result) break;
      steps++;
    }

    expect(session.isFinished()).toBe(true);
    expect(steps).toBeGreaterThan(0);
  });

  it("should provide per-chip chip prefab names", async () => {
    const { chip1Path, envPath } = setupMultiChipEnv();
    const session = new IC10DebugSession();
    await session.start(chip1Path, envPath);

    expect(session.getChipPrefab(1)).toBe("StructureCircuitHousingCompact");
    expect(session.getChipPrefab(2)).toBe("StructureCircuitHousingCompact");
  });

  it("should provide per-chip file paths", async () => {
    const { chip1Path, envPath } = setupMultiChipEnv();
    const session = new IC10DebugSession();
    await session.start(chip1Path, envPath);

    expect(session.getChipFile(1)).toBe(path.join(TMP_DIR, "chip1.ic10"));
    expect(session.getChipFile(2)).toBe(path.join(TMP_DIR, "chip2.ic10"));
  });

  it("should return empty network for unknown chip", async () => {
    const { chip1Path, envPath } = setupMultiChipEnv();
    const session = new IC10DebugSession();
    await session.start(chip1Path, envPath);

    const network = session.getNetworkProps(999);
    expect(network).toEqual({});
  });

  it("should return empty registers for unknown chip", async () => {
    const { chip1Path, envPath } = setupMultiChipEnv();
    const session = new IC10DebugSession();
    await session.start(chip1Path, envPath);

    const regs = session.getRegisters(999);
    expect(regs).toEqual({});
  });
});
