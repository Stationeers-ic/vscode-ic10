import { afterEach, describe, expect, test } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { compile } from "@stationeers-ic/icx";
import type { DebugProtocol } from "vscode-debugprotocol";
import { IC10DebugAdapter } from "../../src/debug/adapter";
import { IC10DebugSession } from "../../src/debug/session";
import { createDebugVariables } from "../../src/icx/output";

const directories: string[] = [];

afterEach(() => {
  while (directories.length) fs.rmSync(directories.pop()!, { recursive: true, force: true });
});

function tempDirectory(prefix: string): string {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  directories.push(directory);
  return directory;
}

function makeRawFixture(code: string, extraDevices: any[] = [], extraPins: any[] = []) {
  const directory = tempDirectory("ic10-debug-regression-");
  const program = path.join(directory, "main.ic10");
  const environment = path.join(directory, "main.ic.json");
  fs.writeFileSync(program, code, "utf-8");
  fs.writeFileSync(
    environment,
    JSON.stringify({
      version: 1,
      chips: [{ id: 1, file: "main.ic10" }],
      devices: [
        {
          id: 1,
          PrefabName: "StructureCircuitHousingCompact",
          chip: 1,
          ports: [{ port: "Data Input", network: "base" }],
          pins: extraPins,
        },
        ...extraDevices,
      ],
      networks: [{ id: "base", type: "data" }],
    }),
    "utf-8",
  );
  return { directory, program, environment };
}

const ISSUE_ICX_SOURCE = `use alias
alias Pipe d0
alias Valve d1
var temperature = Pipe.Temperature

func shouldEnable(value) {
  return value > 100
}

if shouldEnable(temperature) {
  Valve.On = true
} else {
  Valve.On = false
}

yield
`;

async function makeIssueIcxFixture(temperature: number) {
  const directory = tempDirectory("icx-issue-regression-");
  const sourceName = "program";
  const sourcePath = path.join(directory, `${sourceName}.icx`);
  const programPath = path.join(directory, `${sourceName}.ic10`);
  const manifestPath = path.join(directory, `${sourceName}.m.json`);
  const environmentPath = path.join(directory, `${sourceName}.ic.json`);
  fs.writeFileSync(sourcePath, ISSUE_ICX_SOURCE, "utf-8");
  const result = await compile(ISSUE_ICX_SOURCE, { sourceName, locale: "en" });
  expect(result.diagnostics.filter((diagnostic) => diagnostic.severity === "error")).toEqual([]);
  const output = result.outputs[0]!;
  fs.writeFileSync(programPath, output.code, "utf-8");
  fs.writeFileSync(
    manifestPath,
    JSON.stringify({
      source: `${sourceName}.icx`,
      outputs: [
        {
          name: output.name,
          file: output.fileName,
          sourceMap: output.sourceMap,
          variables: createDebugVariables(result.analysis, output.name),
          consoleEvents: output.consoleEvents,
        },
      ],
    }),
    "utf-8",
  );
  fs.writeFileSync(
    environmentPath,
    JSON.stringify({
      version: 1,
      chips: [{ id: 1, file: `${sourceName}.ic10` }],
      devices: [
        {
          id: 1,
          PrefabName: "StructureCircuitHousingCompact",
          chip: 1,
          ports: [{ port: "Data Input", network: "base" }],
          pins: [
            { pin: "d0", device: 2 },
            { pin: "d1", device: 3 },
          ],
        },
        {
          id: 2,
          PrefabName: "StructurePipeAnalysizer",
          ports: [{ port: "Data Input", network: "base" }],
          props: [{ name: "Temperature", value: temperature }],
        },
        {
          id: 3,
          PrefabName: "StructureDigitalValve",
          ports: [{ port: "Data Input", network: "base" }],
        },
      ],
      networks: [{ id: "base", type: "data" }],
    }),
    "utf-8",
  );
  const session = new IC10DebugSession();
  const started = await session.start(programPath, environmentPath, [], {
    sourcePath,
    manifestPath,
    housing: output.name,
  });
  expect(started.errors).toEqual([]);
  return { session, sourcePath, programPath, environmentPath, icxSource: { sourcePath, manifestPath, housing: output.name } };
}

async function waitForCondition(predicate: () => boolean, timeoutMs = 2000): Promise<void> {
  const started = Date.now();
  while (!predicate()) {
    if (Date.now() - started > timeoutMs) throw new Error("Timed out waiting for condition");
    await new Promise<void>((resolve) => setTimeout(resolve, 5));
  }
}

describe("Issue 8103739795 IcX shouldEnable regression", () => {
  for (const [temperature, expectedValveOn] of [
    [150, 1],
    [50, 0],
  ] as const) {
    test(`Temperature=${temperature} sets Valve.On=${expectedValveOn}, stops at yield, and EOF stays off line 1`, async () => {
      const { session, sourcePath } = await makeIssueIcxFixture(temperature);

      const first = await session.continue();
      expect(first).toMatchObject({ stopped: true, reason: "yield" });
      expect(session.isFinished()).toBe(false);
      expect(session.getCurrentLocation().path).toBe(sourcePath);
      expect(session.getCurrentLine()).toBeGreaterThan(1);
      expect(session.getDevices(1).d1.On).toBe(expectedValveOn);

      const second = await session.continue();
      expect(second?.stopped).toBe(false);
      expect(session.isFinished()).toBe(true);
      expect(session.getCurrentLocation().path).toBe(sourcePath);
      expect(session.getCurrentLocation().line).toBeGreaterThan(1);
      expect(session.getDevices(1).d1.On).toBe(expectedValveOn);
      expect(session.getIcxVariableValue("temperature")).toMatchObject({ value: temperature });
    });
  }

  test("IcX F10 steps over shouldEnable from the if line to the branch line and never maps EOF to line 1", async () => {
    const { session } = await makeIssueIcxFixture(150);
    const visitedLines: number[] = [];
    for (let index = 0; index < 10 && session.getCurrentLine() !== 10; index++) {
      const result = await session.stepSourceLine("next");
      expect(result).not.toBeNull();
      visitedLines.push(session.getCurrentLine());
    }
    expect(session.getCurrentLine()).toBe(10);
    expect(visitedLines).toEqual([2, 3, 4, 10]);

    const overIf = await session.stepSourceLine("next");
    expect(overIf?.stoppedReason).toBe("step");
    expect(session.getCurrentLine()).toBe(11);

    const stepIn = await session.stepSourceLine("in");
    expect(stepIn).not.toBeNull();
    expect(session.getDevices(1).d1.On).toBe(1);
    expect(session.isFinished()).toBe(false);

    let yieldStop = false;
    for (let index = 0; index < 5; index++) {
      const result = await session.stepSourceLine("next");
      if (result?.stoppedReason === "yield") {
        yieldStop = true;
        break;
      }
    }
    expect(yieldStop).toBe(true);
    expect(session.getCurrentLine()).toBe(16);
  });
});

describe("Yield, sleep, breakpoints and jump-limit execution semantics", () => {
  test("Continue stops at each yield tick boundary repeatedly without disposing the session", async () => {
    const { program, environment } = makeRawFixture("start:\nyield\nj start\n");
    const session = new IC10DebugSession();
    expect((await session.start(program, environment)).errors).toEqual([]);

    for (let iteration = 0; iteration < 5; iteration++) {
      const result = await session.continue();
      expect(result).toMatchObject({ stopped: true, reason: "yield" });
      expect(session.isFinished()).toBe(false);
      expect(result?.env.version).toBeDefined();
    }
    expect(session.getRegisters(1)).toBeDefined();
    await session.dispose();
  });

  test("sleep 5 loop uses simulated sleep and responds to Pause in under 500 ms", async () => {
    const { program, environment } = makeRawFixture("start:\nsleep 5\nj start\n");
    const session = new IC10DebugSession();
    await session.start(program, environment);

    let pauseRequested = false;
    const timer = setTimeout(() => {
      pauseRequested = true;
    }, 30);
    const startedAt = Date.now();
    const result = await session.continue(() => pauseRequested);
    const elapsed = Date.now() - startedAt;
    clearTimeout(timer);

    expect(elapsed).toBeLessThan(500);
    expect(result).toMatchObject({ stopped: true, reason: "pause" });
    expect(session.isFinished()).toBe(false);
    const runner = (session as any).runners[0];
    expect(runner.realContext.sleepHandler).toBeDefined();
    await session.dispose();
    expect(runner.realContext.sleepHandler).toBeUndefined();
  });

  test("Continue skips a breakpoint at the current PC once and hits it again on the next loop pass", async () => {
    const { program, environment } = makeRawFixture("loop:\nadd r0 r0 1\nj loop\n");
    const session = new IC10DebugSession();
    await session.start(program, environment);
    session.setBreakpoints(program, [{ line: 2 }]);

    const first = await session.continue();
    expect(first).toMatchObject({ stopped: true, reason: "breakpoint", line: 2 });
    expect(session.getRegisters(1).r0).toBe(0);

    const second = await session.continue();
    expect(second).toMatchObject({ stopped: true, reason: "breakpoint", line: 2 });
    expect(session.getRegisters(1).r0).toBe(1);
  });

  test("a breakpoint at the entry instruction is hit on the first Continue", async () => {
    const { program, environment } = makeRawFixture("move r0 5\nyield\n");
    const session = new IC10DebugSession();
    await session.start(program, environment);
    session.setBreakpoints(program, [{ line: 1 }]);

    const result = await session.continue();
    expect(result).toMatchObject({ stopped: true, reason: "breakpoint", line: 1 });
    expect(session.getRegisters(1).r0).toBe(0);
    await session.continue();
    expect(session.getRegisters(1).r0).toBe(5);
  });

  test("a breakpoint on a yield instruction is hit again across repeated Continue calls", async () => {
    const { program, environment } = makeRawFixture("move r0 0\nyield\nj 1\n");
    const session = new IC10DebugSession();
    await session.start(program, environment);
    session.setBreakpoints(program, [{ line: 2 }]);

    const reasons: Array<string | null | undefined> = [];
    let breakpointHits = 0;
    for (let index = 0; index < 6; index++) {
      const result = await session.continue();
      reasons.push(result?.reason);
      if (result?.reason === "breakpoint") {
        breakpointHits++;
        expect(result.line).toBe(2);
        if (breakpointHits === 2) break;
      }
    }
    expect(breakpointHits).toBe(2);
    expect(reasons).toContain("yield");
    expect(session.isFinished()).toBe(false);
  });

  test("jump-limit exhaustion pauses with visible errors instead of silently disposing the session", async () => {
    const { program, environment } = makeRawFixture("loop:\nj loop\n");
    const session = new IC10DebugSession();
    await session.start(program, environment);

    const result = await session.continue();
    expect(result).toMatchObject({ stopped: true, reason: "pause" });
    expect(result?.errors.length).toBeGreaterThan(0);
    expect(result?.errors.join("\n")).toContain("(IC10 line");
    expect(session.isFinished()).toBe(false);
    expect(session.getRegisters(1)).toBeDefined();
  });

  test("Continue serializes environment only when returning, not on every instruction", async () => {
    const body = Array.from({ length: 12 }, (_, index) => `add r${(index % 10) + 1} r${(index % 10) + 1} 1`).join("\n");
    const { program, environment } = makeRawFixture(`move r0 0\nloop:\n${body}\nadd r0 r0 1\nblt r0 15 loop\nyield\n`);
    const session = new IC10DebugSession();
    await session.start(program, environment);
    session.setBreakpoints(program, [{ line: 16 }]);
    const builder = (session as any).builder;
    let toDataCalls = 0;
    const originalToData = builder.toData.bind(builder);
    builder.toData = (...args: any[]) => {
      toDataCalls++;
      return originalToData(...args);
    };

    const result = await session.continue();
    expect(result).toMatchObject({ stopped: true, reason: "breakpoint" });
    expect(toDataCalls).toBeLessThanOrEqual(4);
  });

  test("runtime IcX errors are mapped to the .icx location with the 0-based IC10 line", async () => {
    const directory = tempDirectory("icx-runtime-error-");
    const sourcePath = path.join(directory, "program.icx");
    const programPath = path.join(directory, "program.ic10");
    const manifestPath = path.join(directory, "program.m.json");
    const environmentPath = path.join(directory, "program.ic.json");
    const source = "d0.On = 1\nyield";
    fs.writeFileSync(sourcePath, source, "utf-8");
    const result = await compile(source, { sourceName: "program", locale: "en" });
    const output = result.outputs[0]!;
    fs.writeFileSync(programPath, output.code, "utf-8");
    fs.writeFileSync(
      manifestPath,
      JSON.stringify({
        outputs: [{ name: output.name, file: output.fileName, sourceMap: output.sourceMap }],
      }),
      "utf-8",
    );
    fs.writeFileSync(
      environmentPath,
      JSON.stringify({
        version: 1,
        chips: [{ id: 1, file: "program.ic10" }],
        devices: [
          {
            id: 1,
            PrefabName: "StructureCircuitHousingCompact",
            chip: 1,
            ports: [{ port: "Data Input", network: "base" }],
          },
        ],
        networks: [{ id: "base", type: "data" }],
      }),
      "utf-8",
    );
    const session = new IC10DebugSession();
    await session.start(programPath, environmentPath, [], {
      sourcePath,
      manifestPath,
      housing: output.name,
    });

    const stepped = await session.step();
    expect(stepped?.errors).toHaveLength(1);
    expect(stepped?.errors[0]).toContain(`${sourcePath}:1:`);
    expect(stepped?.errors[0]).toContain("(IC10 line 0)");
  });
});

let responseSeq = 1000;
function makeResponse(command: string): DebugProtocol.Response {
  return {
    seq: 0,
    type: "response",
    request_seq: ++responseSeq,
    command,
    success: true,
  } as DebugProtocol.Response;
}

class RecordingAdapter extends IC10DebugAdapter {
  readonly wire: Array<Record<string, any>> = [];

  constructor(session: IC10DebugSession) {
    super();
    (this as any).session = session;
  }

  override sendEvent(event: DebugProtocol.Event): void {
    this.wire.push({ kind: "event", event: event.event, body: (event as any).body });
  }

  override sendResponse(response: DebugProtocol.Response): void {
    this.wire.push({
      kind: "response",
      command: response.command,
      request_seq: response.request_seq,
      success: response.success,
      message: response.message,
    });
  }

  doLaunch(args: Record<string, any>): Promise<void> {
    return (this as any).launchRequest(makeResponse("launch"), args);
  }

  doConfigDone(): Promise<void> {
    return (this as any).configurationDoneRequest(makeResponse("configurationDone"), {});
  }

  doContinue(): void {
    (this as any).continueRequest(makeResponse("continue"), {});
  }

  doNext(): Promise<void> {
    return (this as any).nextRequest(makeResponse("next"), {});
  }

  doDisconnect(): Promise<void> {
    return (this as any).disconnectRequest(makeResponse("disconnect"), {});
  }
}

describe("Adapter DAP ordering and StoppedEvent semantics", () => {
  test("launch validation failure sends launch response before TerminatedEvent and leaves no active launch", async () => {
    const { program, environment } = makeRawFixture("s LED Color 0 0 1\n");
    const adapter = new RecordingAdapter(new IC10DebugSession());

    await adapter.doLaunch({ program, environment, stopOnEntry: true, locale: "en" });

    const launchResponseIndex = adapter.wire.findIndex(
      (entry) => entry.kind === "response" && entry.command === "launch",
    );
    const terminatedIndex = adapter.wire.findIndex((entry) => entry.kind === "event" && entry.event === "terminated");
    expect(launchResponseIndex).toBeGreaterThanOrEqual(0);
    expect(terminatedIndex).toBeGreaterThan(launchResponseIndex);
    const outputText = adapter.wire
      .filter((entry) => entry.kind === "event" && entry.event === "output")
      .map((entry) => entry.body.output)
      .join("");
    expect(outputText).toContain("main.ic10:1:1 (IC10 line 0)");

    await adapter.doConfigDone();
    expect(adapter.wire.some((entry) => entry.kind === "event" && entry.event === "stopped")).toBe(false);
  });

  test("launch exception sends failed launch response before TerminatedEvent", async () => {
    const session = { start: async () => Promise.reject(new Error("Invalid environment")) };
    const adapter = new RecordingAdapter(session as any);

    await adapter.doLaunch({ program: "/tmp/missing.ic10", locale: "en" });

    const responseIndex = adapter.wire.findIndex(
      (entry) => entry.kind === "response" && entry.command === "launch" && entry.success === false,
    );
    const terminatedIndex = adapter.wire.findIndex((entry) => entry.kind === "event" && entry.event === "terminated");
    expect(responseIndex).toBeGreaterThanOrEqual(0);
    expect(terminatedIndex).toBeGreaterThan(responseIndex);
  });

  test("step exception sends failed step response before output and TerminatedEvent", async () => {
    const session = {
      stepSourceLine: async () => Promise.reject(new Error("step exploded")),
    };
    const adapter = new RecordingAdapter(session as any);

    await adapter.doNext();

    const responseIndex = adapter.wire.findIndex(
      (entry) => entry.kind === "response" && entry.command === "next" && entry.success === false,
    );
    const terminatedIndex = adapter.wire.findIndex((entry) => entry.kind === "event" && entry.event === "terminated");
    expect(responseIndex).toBeGreaterThanOrEqual(0);
    expect(terminatedIndex).toBeGreaterThan(responseIndex);
  });

  test("Continue stops on yield with StoppedEvent reason yield, keeps session alive, and terminates after response at EOF", async () => {
    const { program, environment } = makeRawFixture("yield\nmove r0 1\n");
    const session = new IC10DebugSession();
    const adapter = new RecordingAdapter(session);

    await adapter.doLaunch({ program, environment, stopOnEntry: true, locale: "en" });
    await adapter.doConfigDone();
    expect(adapter.wire.some((entry) => entry.body?.reason === "entry")).toBe(true);

    adapter.doContinue();
    await waitForCondition(() =>
      adapter.wire.some((entry) => entry.kind === "event" && entry.event === "stopped" && entry.body?.reason === "yield"),
    );
    expect(adapter.wire.some((entry) => entry.kind === "event" && entry.event === "terminated")).toBe(false);
    expect(session.isFinished()).toBe(false);

    adapter.doContinue();
    await waitForCondition(() =>
      adapter.wire.some((entry) => entry.kind === "event" && entry.event === "terminated"),
    );
    expect(session.isFinished()).toBe(true);
    expect(session.getCurrentLine()).toBeGreaterThan(1);

    const continueResponses = adapter.wire
      .map((entry, index) => ({ entry, index }))
      .filter(({ entry }) => entry.kind === "response" && entry.command === "continue");
    const terminatedIndex = adapter.wire.findIndex((entry) => entry.kind === "event" && entry.event === "terminated");
    expect(continueResponses.length).toBe(2);
    expect(continueResponses[1]!.index).toBeLessThan(terminatedIndex);
  });
});
