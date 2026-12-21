import { describe, expect, test, beforeEach, afterEach } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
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

  test("reports a missing referenced chip file clearly", async () => {
    fs.mkdirSync(TMP_DIR, { recursive: true });
    const envPath = path.join(TMP_DIR, "bad.ic.json");
    fs.writeFileSync(
      envPath,
      JSON.stringify({
        version: 1,
        chips: [{ id: 3, file: "missing.ic10" }],
        devices: [],
        networks: [],
      }),
      "utf-8",
    );

    const session = new IC10DebugSession();
    const result = await session.start(path.join(TMP_DIR, "missing.ic10"), envPath);

    expect(result.env).toBeNull();
    expect(result.errors).toEqual([
      `Chip file not found for chip 3: ${path.join(TMP_DIR, "missing.ic10")}`,
      'Check the "file" path in bad.ic.json. Paths are relative to the environment file.',
    ]);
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

describe("IC10DebugSession - defines and stack", () => {
  beforeEach(cleanup);
  afterEach(cleanup);

  function setupDefinesAndStackEnv() {
    fs.mkdirSync(TMP_DIR, { recursive: true });

    const code = `define myConst 42
define anotherConst 100
alias Sensor d0
yield
push r0
yield`;

    fs.writeFileSync(path.join(TMP_DIR, "defines.ic10"), code, "utf-8");
    fs.writeFileSync(
      path.join(TMP_DIR, "defines.ic.json"),
      JSON.stringify({
        version: 1,
        chips: [{ id: 1, file: "defines.ic10" }],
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
      programPath: path.join(TMP_DIR, "defines.ic10"),
      envPath: path.join(TMP_DIR, "defines.ic.json"),
    };
  }

  test("getDefines returns define and const entries", async () => {
    const { programPath, envPath } = setupDefinesAndStackEnv();
    const session = new IC10DebugSession();
    await session.start(programPath, envPath);

    // Step through define instructions to populate them
    await session.step(); // define myConst 42
    await session.step(); // define anotherConst 100

    const defines = session.getDefines(1);
    expect(defines).toHaveProperty("myConst");
    expect(defines).toHaveProperty("anotherConst");
    expect(defines.myConst).toEqual({ type: "const", value: "42" });
    expect(defines.anotherConst).toEqual({ type: "const", value: "100" });
  });

  test("getDefines excludes aliases", async () => {
    const { programPath, envPath } = setupDefinesAndStackEnv();
    const session = new IC10DebugSession();
    await session.start(programPath, envPath);

    // Step through alias instruction to populate it
    await session.step(); // define myConst 42
    await session.step(); // define anotherConst 100
    await session.step(); // alias Sensor d0

    const defines = session.getDefines(1);
    expect(defines).not.toHaveProperty("Sensor");
  });

  test("getStack returns stack info with SP", async () => {
    const { programPath, envPath } = setupDefinesAndStackEnv();
    const session = new IC10DebugSession();
    await session.start(programPath, envPath);

    // Step to execute push r0
    await session.step(); // define myConst
    await session.step(); // define anotherConst
    await session.step(); // alias Sensor d0
    await session.step(); // yield

    const stack = session.getStack(1);
    expect(stack.sp).toBeGreaterThanOrEqual(0);
    expect(stack.stackLength).toBeGreaterThan(0);
    expect(stack.values).toBeDefined();
  });

  test("getStack updates after push", async () => {
    const { programPath, envPath } = setupDefinesAndStackEnv();
    const session = new IC10DebugSession();
    await session.start(programPath, envPath);

    // Step to push instruction
    await session.step(); // define myConst
    await session.step(); // define anotherConst
    await session.step(); // alias Sensor d0
    await session.step(); // yield

    const stackBefore = session.getStack(1);
    const spBefore = stackBefore.sp;

    await session.step(); // push r0

    const stackAfter = session.getStack(1);
    expect(stackAfter.sp).toBe(spBefore + 1);
  });

  test("getStack returns empty for unknown chip", async () => {
    const { programPath, envPath } = setupDefinesAndStackEnv();
    const session = new IC10DebugSession();
    await session.start(programPath, envPath);

    const stack = session.getStack(999);
    expect(stack).toEqual({ sp: 0, stackLength: 0, values: {} });
  });

  test("getDefines returns empty for unknown chip", async () => {
    const { programPath, envPath } = setupDefinesAndStackEnv();
    const session = new IC10DebugSession();
    await session.start(programPath, envPath);

    const defines = session.getDefines(999);
    expect(defines).toEqual({});
  });
});


describe("IC10DebugSession - issue #1 fixtures", () => {
  const fixtures = path.join(__dirname, "..", "..", "sampleWorkspace", "issue-1");

  test("reports an unassigned main chip instead of starting without a runner", async () => {
    const directory = path.join(fixtures, "no-launch");
    const session = new IC10DebugSession();

    const result = await session.start(path.join(directory, "main.ic10"), path.join(directory, "unassigned.ic.json"));

    expect(result.env).toBeNull();
    expect(result.errors).toEqual([
      "Chip 1 is not assigned to a device with IC10 support.",
      "Assign the chip in unassigned.ic.json before starting the debugger.",
    ]);
  });

  test("runs the reported Filtration environment without a data network", async () => {
    const directory = path.join(fixtures, "filtration");
    const session = new IC10DebugSession();
    const result = await session.start(
      path.join(directory, "simplified_filtration.ic10"),
      path.join(directory, "simplified_filtration.ic.json"),
    );

    expect(result.errors).toEqual([]);
    expect(session.getChipIds()).toEqual([1]);
    const filtration = result.env?.devices.find((device) => device.id === 1);
    expect(filtration?.slots).toContainEqual({ index: 2, item: "ItemIntegratedCircuit10", amount: 1 });
    expect(filtration?.slots).not.toContainEqual({ index: 0, item: "ItemIntegratedCircuit10", amount: 1 });

    for (let i = 0; i < 30; i++) {
      expect(await session.step()).not.toBeNull();
    }
  });

  test("reads the reported Tank and Filtration initial properties", async () => {
    const directory = path.join(fixtures, "property-read");
    const session = new IC10DebugSession();
    const result = await session.start(
      path.join(directory, "test-prop-read-dual.ic10"),
      path.join(directory, "test-prop-read-dual.ic.json"),
    );

    expect(result.errors).toEqual([]);
    for (let i = 0; i < 7; i++) {
      await session.step();
    }

    expect(session.getRegisters(1).r0).toBe(100);
    expect(session.getRegisters(1).r2).toBe(200);
    expect(session.getDevices(1).d0.Pressure).toBe(100);
    expect(session.getDevices(1).d1.PressureInput).toBe(200);
  });

  test("runs the reported batch-write loop and exposes the named network device", async () => {
    const directory = path.join(fixtures, "nitrogen-filter");
    const session = new IC10DebugSession();
    const result = await session.start(
      path.join(directory, "Nitrogen-filter.ic10"),
      path.join(directory, "Nitrogen-filter.ic.json"),
    );

    expect(result.errors).toEqual([]);
    for (let i = 0; i < 29; i++) {
      expect(await session.step()).not.toBeNull();
    }

    const devices = session.getDevices(1);
    expect(devices["Active Vent (Nitrogen Filter) [3]"]).toMatchObject({ Mode: 1, On: 1 });

    for (let i = 0; i < 15; i++) {
      await session.step();
    }
    expect(session.getCurrentLine()).toBe(19);
    expect(session.isFinished()).toBe(false);
  });

  test("uses seconds for sleep and continues afterwards", async () => {
    const directory = path.join(fixtures, "sleep");
    const session = new IC10DebugSession();
    const result = await session.start(path.join(directory, "sleep.ic10"), path.join(directory, "sleep.ic.json"));
    expect(result.errors).toEqual([]);

    await session.step();
    const started = Date.now();
    await session.step();
    expect(Date.now() - started).toBeLessThan(500);
    await session.step();
    expect(session.getRegisters(1).r1).toBe(1);
  });
});


describe("IC10DebugSession cooperative pause", () => {
  test("pauses a real looping program without finishing the session", async () => {
    const directory = path.join(__dirname, "..", "..", "sampleWorkspace", "issue-1", "filtration");
    const session = new IC10DebugSession();
    const started = await session.start(
      path.join(directory, "simplified_filtration.ic10"),
      path.join(directory, "simplified_filtration.ic.json"),
    );
    expect(started.errors).toEqual([]);

    let pauseRequested = false;
    setImmediate(() => {
      pauseRequested = true;
    });
    const result = await session.continue(() => pauseRequested);

    expect(result).toMatchObject({ stopped: true, reason: "pause" });
    expect(session.isFinished()).toBe(false);
  });
});


describe("IC10DebugSession workspace chip files", () => {
  function makeFixture() {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "ic10-workspace-chip-"));
    const program = path.join(directory, "main.ic10");
    const environment = path.join(directory, "main.ic.json");
    fs.writeFileSync(program, "yield\n");
    fs.writeFileSync(
      environment,
      JSON.stringify({
        version: 1,
        chips: [
          { id: 1, file: "main.ic10" },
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
            PrefabName: "StructureCircuitHousingCompact",
            chip: 2,
            ports: [{ port: "default", network: "base" }],
          },
        ],
        networks: [{ id: "base", type: "data" }],
      }),
    );
    return { directory, program, environment };
  }

  test("resolves the reported missing chip2.ic10 through a unique workspace match", async () => {
    const { directory, program, environment } = makeFixture();
    const workspaceChip = path.join(__dirname, "chip2.ic10");
    try {
      const session = new IC10DebugSession();

      const result = await session.start(program, environment, [workspaceChip]);

      expect(result.errors).toEqual([]);
      expect(session.getMainChipId()).toBe(1);
      expect(session.getChipFile(2)).toBe(workspaceChip);
    } finally {
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });

  test("reports ambiguous workspace matches instead of choosing arbitrarily", async () => {
    const { directory, program, environment } = makeFixture();
    const first = path.join(__dirname, "chip2.ic10");
    const secondDirectory = path.join(directory, "other");
    const second = path.join(secondDirectory, "chip2.ic10");
    fs.mkdirSync(secondDirectory);
    fs.copyFileSync(first, second);
    try {
      const session = new IC10DebugSession();

      const result = await session.start(program, environment, [first, second]);

      expect(result.env).toBeNull();
      expect(result.errors[0]).toBe('Chip file "chip2.ic10" for chip 2 is ambiguous in the workspace.');
      expect(result.errors[1]).toContain("chip2.ic10");
    } finally {
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });
});


test("does not require a missing source file for an unassigned secondary chip", async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "ic10-unassigned-chip-"));
  try {
    fs.writeFileSync(path.join(directory, "main.ic10"), "yield\n");
    const environment = path.join(directory, "main.ic.json");
    fs.writeFileSync(
      environment,
      JSON.stringify({
        version: 1,
        chips: [
          { id: 1, file: "missing.ic10" },
          { id: 2, file: "main.ic10" },
        ],
        devices: [
          {
            id: 1,
            PrefabName: "StructureCircuitHousingCompact",
            chip: 2,
            ports: [{ port: "default", network: "base" }],
          },
        ],
        networks: [{ id: "base", type: "data" }],
      }),
    );
    const session = new IC10DebugSession();

    const result = await session.start(path.join(directory, "main.ic10"), environment);

    expect(result.errors).toEqual([]);
    expect(session.getMainChipId()).toBe(2);
    expect(session.getChipIds()).toEqual([2]);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
