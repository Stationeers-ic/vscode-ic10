import { describe, expect, mock, test } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { compile } from "@stationeers-ic/icx";
import type { DebugProtocol } from "vscode-debugprotocol";
import { IC10DebugAdapter } from "../../src/debug/adapter";
import { IC10DebugSession } from "../../src/debug/session";
import { createDebugVariables } from "../../src/icx/output";

function makeResponse(command: string): any {
  return {
    seq: 0,
    type: "response",
    request_seq: 1,
    command,
    success: true,
  };
}

function makeSession(overrides: Record<string, any> = {}) {
  return {
    start: mock(async () => ({ errors: [], env: null })),
    getMainChipId: () => 1,
    getIcxVariableValue: () => undefined,
    continue: mock(async () => ({ line: 1, stopped: true, env: {}, errors: [] })),
    dispose: mock(async () => {}),
    isFinished: () => false,
    ...overrides,
  };
}

class TestAdapter extends IC10DebugAdapter {
  readonly events: DebugProtocol.Event[] = [];
  readonly responses: DebugProtocol.Response[] = [];

  constructor(session: any) {
    super();
    (this as any).session = session;
    session.onConsoleOutput?.((output: any) => (this as any).sendConsoleOutput(output));
  }

  override sendEvent(event: DebugProtocol.Event): void {
    this.events.push(event);
  }

  override sendResponse(response: DebugProtocol.Response): void {
    this.responses.push(response);
  }

  completeConfiguration(): Promise<void> {
    return this.configurationDoneRequest(makeResponse("configurationDone"), {});
  }

  launch(
    args: {
      stopOnEntry?: boolean;
      program?: string;
      ic10Program?: string;
      environment?: string;
      icxSource?: string;
      icxManifest?: string;
      icxHousing?: string;
    } = {},
  ): Promise<void> {
    const dir = path.join(__dirname, "..", "..", "sampleWorkspace", "issue-1", "no-launch");
    return this.launchRequest(makeResponse("launch"), {
      program: path.join(dir, "main.ic10"),
      environment: path.join(dir, "main.ic.json"),
      ...args,
    });
  }

  next(): Promise<void> {
    return this.nextRequest(makeResponse("next"), {});
  }

  continue(): void {
    this.continueRequest(makeResponse("continue"), {});
  }

  pause(): void {
    this.pauseRequest(makeResponse("pause"), {});
  }

  disconnect(): Promise<void> {
    return this.disconnectRequest(makeResponse("disconnect"), {});
  }

  async variables(variablesReference: number): Promise<any> {
    const response = makeResponse("variables");
    await this.variablesRequest(response, { variablesReference });
    return response;
  }

  evaluate(expression: string, context: "hover" | "watch" | "repl" = "hover"): any {
    const response = makeResponse("evaluate");
    this.evaluateRequest(response, { expression, context } as DebugProtocol.EvaluateArguments);
    return response;
  }

  stack(): any {
    const response = makeResponse("stackTrace");
    this.stackTraceRequest(response, { threadId: 1 });
    return response;
  }

  stoppedEvents() {
    return this.events.filter((event) => event.event === "stopped");
  }
}

describe("IC10DebugAdapter launch synchronization", () => {
  test("waits for launch when configurationDone arrives first", async () => {
    let finishStart!: () => void;
    const startGate = new Promise<void>((resolve) => {
      finishStart = resolve;
    });
    const session = makeSession({
      start: mock(async () => {
        await startGate;
        return { errors: [], env: null };
      }),
      getMainChipId: () => 7,
    });
    const adapter = new TestAdapter(session);

    const launch = adapter.launch();
    await adapter.completeConfiguration();

    expect(adapter.stoppedEvents()).toHaveLength(0);

    finishStart();
    await launch;

    expect(adapter.stoppedEvents()).toHaveLength(1);
    expect(adapter.stoppedEvents()[0].body).toMatchObject({ reason: "entry", threadId: 7 });
  });

  test("continues automatically when stopOnEntry is false", async () => {
    const session = makeSession({ getMainChipId: () => 4 });
    const adapter = new TestAdapter(session);

    await adapter.launch({ stopOnEntry: false });
    expect(adapter.stoppedEvents()).toHaveLength(0);

    await adapter.completeConfiguration();

    expect(session.continue).toHaveBeenCalledTimes(1);
    expect(adapter.stoppedEvents()).toHaveLength(1);
    expect(adapter.stoppedEvents()[0].body).toMatchObject({ reason: "breakpoint", threadId: 4 });
  });

  test("reports initialization exceptions and terminates", async () => {
    const session = makeSession({
      start: mock(async () => {
        throw new Error("Invalid environment");
      }),
    });
    const adapter = new TestAdapter(session);

    await adapter.launch();

    const response = adapter.responses.at(-1);
    expect(response?.success).toBe(false);
    expect(response?.message).toBe("Invalid environment");
    expect(adapter.events.some((event) => event.event === "terminated")).toBe(true);
    expect(
      adapter.events.some(
        (event) => event.event === "output" && event.body?.output?.includes("Invalid environment"),
      ),
    ).toBe(true);
  });

  test("reports validation source positions in Debug Console output", async () => {
    const session = makeSession({
      start: mock(async () => ({
        errors: ["main.ic10:1:1 ARGUMENT_ERROR: Invalid count of arguments: 5 (expected: 3)"],
        env: null,
      })),
    });
    const adapter = new TestAdapter(session);

    await adapter.launch();

    expect(
      adapter.events.some(
        (event) => event.event === "output" && event.body?.output?.includes("main.ic10:1:1 ARGUMENT_ERROR"),
      ),
    ).toBe(true);
    expect(adapter.events.some((event) => event.event === "terminated")).toBe(true);
  });

  test("executes generated IC10 while keeping IcX as the source program", async () => {
    const start = mock(async () => ({ errors: [], env: null }));
    const adapter = new TestAdapter(makeSession({ start }));
    const source = path.join(os.tmpdir(), "source.icx");
    const executable = path.join(os.tmpdir(), "source.ic10");

    await adapter.launch({ program: source, ic10Program: executable });

    expect(start).toHaveBeenCalledWith(executable, expect.any(String), [], undefined, "en");
  });

  test("keeps execution, stack frames and variable hover in IcX end to end", async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "icx-adapter-e2e-"));
    try {
      const sourcePath = path.join(directory, "program.icx");
      const programPath = path.join(directory, "program.ic10");
      const manifestPath = path.join(directory, "program.m.json");
      const environmentPath = path.join(directory, "program.ic.json");
      const result = await compile("var value = 1\nyield", { sourceName: "program", locale: "en" });
      const output = result.outputs[0]!;
      fs.writeFileSync(sourcePath, "var value = 1\nyield");
      fs.writeFileSync(programPath, output.code);
      fs.writeFileSync(manifestPath, JSON.stringify({
        outputs: [{
          name: output.name,
          file: output.fileName,
          sourceMap: output.sourceMap,
          variables: createDebugVariables(result.analysis, output.name),
        }],
      }));
      fs.writeFileSync(environmentPath, JSON.stringify({
        version: 1,
        chips: [{ id: 1, file: "program.ic10" }],
        devices: [{ id: 1, PrefabName: "StructureCircuitHousingCompact", chip: 1 }],
        networks: [],
      }));
      const adapter = new TestAdapter(new IC10DebugSession());

      const launch = adapter.launch({
        program: sourcePath,
        ic10Program: programPath,
        environment: environmentPath,
        icxSource: sourcePath,
        icxManifest: manifestPath,
        icxHousing: output.name,
      });
      await adapter.completeConfiguration();
      await launch;
      await adapter.next();

      expect(adapter.stack().body.stackFrames[0].source.path).toBe(sourcePath);
      expect(adapter.evaluate("value").body.result).toBe("value → r0 = 1");
    } finally {
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });

  test("sends console log, warn and error to VS Code with source locations", async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "icx-console-adapter-"));
    try {
      const sourcePath = path.join(directory, "program.icx");
      const programPath = path.join(directory, "program.ic10");
      const manifestPath = path.join(directory, "program.m.json");
      const environmentPath = path.join(directory, "program.ic.json");
      const source = `var a = 555
debug.log("Message", a)
debug.warn("Warn", a)
debug.error("Error", a)`;
      const result = await compile(source, { sourceName: "program", locale: "en" });
      const output = result.outputs[0]!;
      fs.writeFileSync(sourcePath, source);
      fs.writeFileSync(programPath, output.code);
      fs.writeFileSync(manifestPath, JSON.stringify({
        outputs: [{
          name: output.name,
          file: output.fileName,
          sourceMap: output.sourceMap,
          variables: createDebugVariables(result.analysis, output.name),
          consoleEvents: output.consoleEvents,
        }],
      }));
      fs.writeFileSync(environmentPath, JSON.stringify({
        version: 1,
        chips: [{ id: 1, file: "program.ic10" }],
        devices: [{ id: 1, PrefabName: "StructureCircuitHousingCompact", chip: 1 }],
        networks: [],
      }));
      const adapter = new TestAdapter(new IC10DebugSession());
      const launch = adapter.launch({
        program: sourcePath,
        ic10Program: programPath,
        environment: environmentPath,
        icxSource: sourcePath,
        icxManifest: manifestPath,
        icxHousing: output.name,
      });
      await adapter.completeConfiguration();
      await launch;
      await adapter.next();
      await adapter.next();

      const messages = adapter.events.filter((event) => event.event === "output");
      expect(messages.map((event) => [event.body.category, event.body.output])).toEqual([
        ["stdout", "Message 555\n"],
        ["stderr", "Warn 555\n"],
        ["stderr", "Error 555\n"],
      ]);
      expect(messages[0].body).toMatchObject({ source: { path: sourcePath }, line: 2, column: 1 });
    } finally {
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });

  test("starts the sample environment and stops on the real chip", async () => {
    const adapter = new TestAdapter(new IC10DebugSession());

    const launch = adapter.launch();
    await adapter.completeConfiguration();
    await launch;

    expect(adapter.responses.find((response) => response.command === "launch")?.success).toBe(true);
    expect(adapter.stoppedEvents()).toHaveLength(1);
    expect(adapter.stoppedEvents()[0].body).toMatchObject({ reason: "entry", threadId: 1 });
  });

  test("reports a step exception and terminates", async () => {
    const session = makeSession({
      step: mock(async () => {
        throw new Error("step exploded");
      }),
    });
    const adapter = new TestAdapter(session);

    await adapter.next();

    expect(adapter.responses.at(-1)).toMatchObject({ command: "next", success: false, message: "step exploded" });
    expect(
      adapter.events.some((event) => event.event === "output" && event.body?.output?.includes("step exploded")),
    ).toBe(true);
    expect(adapter.events.some((event) => event.event === "terminated")).toBe(true);
  });

  test("terminates instead of leaving the client running when a step returns null", async () => {
    const adapter = new TestAdapter(makeSession({ step: mock(async () => null) }));

    await adapter.next();

    expect(adapter.responses.at(-1)).toMatchObject({ command: "next", success: true });
    expect(adapter.events.some((event) => event.event === "terminated")).toBe(true);
  });

  test("responds to Continue immediately and supports Pause in an infinite run", async () => {
    let cycles = 0;
    const session = makeSession({
      continue: mock(async (shouldPause: () => boolean) => {
        while (!shouldPause()) {
          cycles++;
          await new Promise<void>((resolve) => setImmediate(resolve));
        }
        return { line: 1, stopped: true, reason: "pause", env: {}, errors: [] };
      }),
    });
    const adapter = new TestAdapter(session);

    adapter.continue();
    expect(adapter.responses.at(-1)).toMatchObject({ command: "continue", success: true });
    await new Promise<void>((resolve) => setImmediate(resolve));
    expect(cycles).toBeGreaterThan(0);

    adapter.pause();
    await new Promise<void>((resolve) => setImmediate(resolve));
    await new Promise<void>((resolve) => setImmediate(resolve));

    expect(adapter.responses.at(-1)).toMatchObject({ command: "pause", success: true });
    expect(adapter.stoppedEvents().at(-1)?.body).toMatchObject({ reason: "pause" });
  });
});


describe("IC10DebugAdapter variables and hovers", () => {
  test("shows aliases beside registers and resolves alias hover values", async () => {
    const session = makeSession({
      getRegisters: () => ({ r0: 1013, sp: 0, ra: 0 }),
      getAliases: () => ({ InputPressure: "r0" }),
    });
    const adapter = new TestAdapter(session);

    const variables = await adapter.variables(1001);
    expect(variables.body.variables).toContainEqual({
      name: "r0 (InputPressure)",
      value: "1013",
      type: "number",
      variablesReference: 0,
    });

    const hover = adapter.evaluate("InputPressure");
    expect(hover.body.result).toBe("InputPressure → r0 = 1013");
  });

  test("returns the current value of an IcX variable on hover", () => {
    const adapter = new TestAdapter(makeSession({
      getIcxVariableValue: (expression: string) => expression === "value" ? { value: 42, location: "r0" } : undefined,
    }));

    const hover = adapter.evaluate("value");

    expect(hover.body).toMatchObject({ result: "value → r0 = 42", type: "number", variablesReference: 0 });
  });

  test("returns instruction documentation instead of undefined while debugging", () => {
    const adapter = new TestAdapter(makeSession());

    const hover = adapter.evaluate("add");

    expect(hover.body.result).toContain("**add**");
    expect(hover.body.result).toContain("```ic10");
    expect(hover.body.type).toBe("markdown");
  });

  test("returns an IcX stack frame with its mapped line and column", () => {
    const sourcePath = path.join(os.tmpdir(), "source.icx");
    const adapter = new TestAdapter(makeSession({
      getCurrentLocation: () => ({ path: sourcePath, line: 12, column: 3 }),
      getChipPrefab: () => "StructureCircuitHousingCompact",
    }));

    const stack = adapter.stack();

    expect(stack.body.stackFrames[0]).toMatchObject({
      line: 12,
      column: 3,
      source: { path: sourcePath },
    });
  });

  test("shows current properties of named devices reached through batch network writes", async () => {
    const directory = path.join(__dirname, "..", "..", "sampleWorkspace", "issue-1", "nitrogen-filter");
    const adapter = new TestAdapter(new IC10DebugSession());
    const launch = adapter.launch({
      program: path.join(directory, "Nitrogen-filter.ic10"),
      environment: path.join(directory, "Nitrogen-filter.ic.json"),
    });
    await adapter.completeConfiguration();
    await launch;
    for (let i = 0; i < 29; i++) {
      await adapter.next();
    }

    const devices = await adapter.variables(1002);
    const vent = devices.body.variables.find(
      (variable: DebugProtocol.Variable) => variable.name === "Active Vent (Nitrogen Filter) [3]",
    );
    expect(vent).toBeDefined();
    const properties = await adapter.variables(vent.variablesReference);

    expect(properties.body.variables).toContainEqual({
      name: "Mode",
      value: "1",
      type: "number",
      variablesReference: 0,
    });
    expect(properties.body.variables).toContainEqual({
      name: "On",
      value: "1",
      type: "number",
      variablesReference: 0,
    });
  });

  test("disposes device plugins during disconnect", async () => {
    const session = makeSession();
    const adapter = new TestAdapter(session);

    await adapter.disconnect();

    expect(session.dispose).toHaveBeenCalledTimes(1);
    expect(adapter.events.some((event) => event.event === "terminated")).toBe(true);
    expect(adapter.responses.at(-1)).toMatchObject({ command: "disconnect", success: true });
  });
});
