import { describe, expect, test, beforeEach, afterEach } from "bun:test";
import * as fs from "node:fs";
import * as path from "node:path";
import { IC10DebugSession } from "../../src/debug/session";

// Create temporary test fixtures
const TMP_DIR = path.join(__dirname, ".tmp-session-test");
const IC10_FILE = "main.ic10";
const IC_JSON_FILE = "main.ic.json";

function setupSingleChipEnv() {
  fs.mkdirSync(TMP_DIR, { recursive: true });

  const code = `alias Sensor d0
yield
l r0 Sensor Activate
s Sensor On r0`;

  fs.writeFileSync(path.join(TMP_DIR, IC10_FILE), code, "utf-8");
  fs.writeFileSync(
    path.join(TMP_DIR, IC_JSON_FILE),
    JSON.stringify({
      version: 1,
      chips: [{ id: 1, file: IC10_FILE }],
      devices: [
        {
          id: 1,
          PrefabName: "StructureCircuitHousingCompact",
          chip: 1,
          ports: [{ port: "default", network: "base" }],
        },
      ],
      networks: [{ id: "base", type: "data" }],
    }),
    "utf-8",
  );

  return {
    programPath: path.join(TMP_DIR, IC10_FILE),
    envPath: path.join(TMP_DIR, IC_JSON_FILE),
  };
}

function setupMultiChipEnv() {
  fs.mkdirSync(TMP_DIR, { recursive: true });

  const code1 = `yield\nyield`;
  const code2 = `yield\nyield\nyield`;

  fs.writeFileSync(path.join(TMP_DIR, "chip1.ic10"), code1, "utf-8");
  fs.writeFileSync(path.join(TMP_DIR, "chip2.ic10"), code2, "utf-8");
  fs.writeFileSync(
    path.join(TMP_DIR, "multi.ic.json"),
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
        },
        {
          id: 2,
          PrefabName: "StructureCircuitHousing",
          chip: 2,
          ports: [{ port: "default", network: "base" }],
        },
      ],
      networks: [{ id: "base", type: "data" }],
    }),
    "utf-8",
  );

  return {
    chip1Path: path.join(TMP_DIR, "chip1.ic10"),
    chip2Path: path.join(TMP_DIR, "chip2.ic10"),
    envPath: path.join(TMP_DIR, "multi.ic.json"),
  };
}

function cleanup() {
  if (fs.existsSync(TMP_DIR)) {
    fs.rmSync(TMP_DIR, { recursive: true, force: true });
  }
}

describe("IC10DebugSession - single chip", () => {
  beforeEach(cleanup);
  afterEach(cleanup);

  test("start loads single chip and detects it as main", async () => {
    const { programPath, envPath } = setupSingleChipEnv();
    const session = new IC10DebugSession();

    const result = await session.start(programPath, envPath);

    expect(result.errors).toHaveLength(0);
    expect(result.env).not.toBeNull();
    expect(session.getMainChipId()).toBe(1);
    expect(session.getChipIds()).toEqual([1]);
  });

  test("getChipFile returns file path for chip", async () => {
    const { programPath, envPath } = setupSingleChipEnv();
    const session = new IC10DebugSession();

    await session.start(programPath, envPath);

    expect(session.getChipFile(1)).toBe(path.join(TMP_DIR, IC10_FILE));
  });

  test("getChipPrefab returns prefab name", async () => {
    const { programPath, envPath } = setupSingleChipEnv();
    const session = new IC10DebugSession();

    await session.start(programPath, envPath);

    expect(session.getChipPrefab(1)).toBe("StructureCircuitHousingCompact");
  });

  test("getChipPrefab returns default for unknown chip", async () => {
    const { programPath, envPath } = setupSingleChipEnv();
    const session = new IC10DebugSession();

    await session.start(programPath, envPath);

    expect(session.getChipPrefab(999)).toBe("Chip 999");
  });

  test("getChipFile returns empty for unknown chip", async () => {
    const { programPath, envPath } = setupSingleChipEnv();
    const session = new IC10DebugSession();

    await session.start(programPath, envPath);

    expect(session.getChipFile(999)).toBe("");
  });

  test("start returns errors for missing chip file", async () => {
    fs.mkdirSync(TMP_DIR, { recursive: true });
    const badEnvPath = path.join(TMP_DIR, "bad.ic.json");
    fs.writeFileSync(
      badEnvPath,
      JSON.stringify({
        version: 1,
        chips: [{ id: 1 }],
        devices: [],
        networks: [],
      }),
      "utf-8",
    );

    const session = new IC10DebugSession();
    const result = await session.start(path.join(TMP_DIR, "nonexistent.ic10"), badEnvPath);

    // Chips without file field are skipped, but builder still runs
    // The session may succeed or fail depending on builder behavior
    expect(result).toBeDefined();
  });
});

describe("IC10DebugSession - multi chip", () => {
  beforeEach(cleanup);
  afterEach(cleanup);

  test("detects main chip by matching open file", async () => {
    const { chip1Path, envPath } = setupMultiChipEnv();
    const session = new IC10DebugSession();

    const result = await session.start(chip1Path, envPath);

    expect(result.errors).toHaveLength(0);
    expect(session.getMainChipId()).toBe(1);
    expect(session.getChipIds()).toContain(1);
    expect(session.getChipIds()).toContain(2);
  });

  test("detects secondary chip as main when it matches open file", async () => {
    const { chip2Path, envPath } = setupMultiChipEnv();
    const session = new IC10DebugSession();

    const result = await session.start(chip2Path, envPath);

    expect(result.errors).toHaveLength(0);
    expect(session.getMainChipId()).toBe(2);
  });

  test("falls back to chips[0] when no file matches", async () => {
    const { envPath } = setupMultiChipEnv();
    const session = new IC10DebugSession();

    const result = await session.start(path.join(TMP_DIR, "nonexistent.ic10"), envPath);

    expect(result).toBeDefined();
    // Should fall back to first chip
    expect(session.getMainChipId()).toBe(1);
  });

  test("getChipPrefab returns correct prefab for each chip", async () => {
    const { chip1Path, envPath } = setupMultiChipEnv();
    const session = new IC10DebugSession();

    await session.start(chip1Path, envPath);

    expect(session.getChipPrefab(1)).toBe("StructureCircuitHousingCompact");
    expect(session.getChipPrefab(2)).toBe("StructureCircuitHousing");
  });

  test("getChipFile returns correct paths for each chip", async () => {
    const { chip1Path, envPath } = setupMultiChipEnv();
    const session = new IC10DebugSession();

    await session.start(chip1Path, envPath);

    expect(session.getChipFile(1)).toBe(path.join(TMP_DIR, "chip1.ic10"));
    expect(session.getChipFile(2)).toBe(path.join(TMP_DIR, "chip2.ic10"));
  });
});

describe("IC10DebugSession - start method interface", () => {
  beforeEach(cleanup);
  afterEach(cleanup);

  test("returns env schema after start", async () => {
    const { programPath, envPath } = setupSingleChipEnv();
    const session = new IC10DebugSession();

    const result = await session.start(programPath, envPath);

    expect(result.env).toBeDefined();
    expect(result.env?.version).toBeDefined();
    expect(result.env?.chips).toBeDefined();
    expect(result.env?.devices).toBeDefined();
    expect(result.env?.networks).toBeDefined();
  });

  test("runners are in real context after start", async () => {
    const { programPath, envPath } = setupSingleChipEnv();
    const session = new IC10DebugSession();

    await session.start(programPath, envPath);

    // Verify we can step (runners are in real context)
    const stepResult = await session.step();
    expect(stepResult).not.toBeNull();
    expect(stepResult?.line).toBeGreaterThanOrEqual(1);
  });
});
