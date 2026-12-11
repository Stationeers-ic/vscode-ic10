import { describe, expect, mock, test } from "bun:test";
import * as path from "node:path";
import type { DebugProtocol } from "vscode-debugprotocol";
import { IC10DebugAdapter } from "../../src/debug/adapter";
import { IC10DebugSession } from "../../src/debug/session";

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
    continue: mock(async () => ({ line: 1, stopped: true, env: {}, errors: [] })),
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

  launch(args: { stopOnEntry?: boolean } = {}): Promise<void> {
    const dir = path.join(__dirname, "..", "..", "sampleWorkspace");
    return this.launchRequest(makeResponse("launch"), {
      program: path.join(dir, "test.ic10"),
      environment: path.join(dir, "test.ic.json"),
      ...args,
    });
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

  test("starts the sample environment and stops on the real chip", async () => {
    const adapter = new TestAdapter(new IC10DebugSession());

    const launch = adapter.launch();
    await adapter.completeConfiguration();
    await launch;

    expect(adapter.responses.find((response) => response.command === "launch")?.success).toBe(true);
    expect(adapter.stoppedEvents()).toHaveLength(1);
    expect(adapter.stoppedEvents()[0].body).toMatchObject({ reason: "entry", threadId: 1 });
  });
});
