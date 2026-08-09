import * as fs from "node:fs";
import * as path from "node:path";
import {
  DebugSession,
  InitializedEvent,
  OutputEvent,
  Source,
  type StackFrame,
  StoppedEvent,
  TerminatedEvent,
  Thread,
} from "vscode-debugadapter";
import type { DebugProtocol } from "vscode-debugprotocol";
import { IC10DebugSession } from "./session";

interface LaunchArgs extends DebugProtocol.LaunchRequestArguments {
  program: string;
  environment?: string;
  stopOnEntry?: boolean;
  trace?: boolean;
}

export class IC10DebugAdapter extends DebugSession {
  private session: IC10DebugSession = new IC10DebugSession();
  private threadId = 1;
  private programPath = "";
  private launchArgs: LaunchArgs | null = null;
  private configurationDone = false;

  constructor() {
    super();
    this.setDebuggerLinesStartAt1(true);
    this.setDebuggerColumnsStartAt1(true);
  }

  protected threadsRequest(response: DebugProtocol.ThreadsResponse): void {
    response.body = {
      threads: [new Thread(this.threadId, "IC10")],
    };
    this.sendResponse(response);
  }

  protected async initializeRequest(response: DebugProtocol.InitializeResponse): Promise<void> {
    console.error("[DEBUG] initializeRequest called");
    response.body = {
      supportsSteppingGranularity: false,
      supportsConditionalBreakpoints: false,
      supportsConfigurationDoneRequest: true,
    };

    this.sendResponse(response);
    this.sendEvent(new InitializedEvent());
  }

  protected async configurationDoneRequest(
    response: DebugProtocol.ConfigurationDoneResponse,
    args: DebugProtocol.ConfigurationDoneArguments,
  ): Promise<void> {
    console.error("[DEBUG] configurationDoneRequest called");
    this.configurationDone = true;
    this.sendResponse(response);

    // Now that VS Code is ready, send the stopped event
    if (this.launchArgs) {
      if (this.launchArgs.stopOnEntry) {
        console.error("[DEBUG] sending StoppedEvent(entry) after configDone");
        this.sendEvent(new StoppedEvent("entry", this.threadId));
      } else {
        const continueResult = await this.session.continue();
        if (continueResult?.stopped) {
          this.sendEvent(new StoppedEvent("breakpoint", this.threadId));
        } else if (this.session.isFinished()) {
          this.sendEvent(new TerminatedEvent());
        }
      }
      this.launchArgs = null;
    }
  }

  protected async launchRequest(response: DebugProtocol.LaunchResponse, args: LaunchArgs): Promise<void> {
    console.error(
      "[DEBUG] launchRequest called, program:",
      args.program,
      "env:",
      args.environment,
      "stopOnEntry:",
      args.stopOnEntry,
    );
    this.programPath = args.program;
    const content = fs.readFileSync(args.program, "utf-8");

    // Resolve environment path
    let envPath = args.environment;
    if (!envPath) {
      const dir = path.dirname(args.program);
      const base = path.basename(args.program, ".ic10");
      envPath = path.join(dir, `${base}.ic.json`);
    }
    console.error("[DEBUG] resolved envPath:", envPath, "env exists:", fs.existsSync(envPath));

    // Start session
    console.error("[DEBUG] calling session.start...");
    const result = await this.session.start(content, envPath);
    console.error("[DEBUG] session.start returned:", JSON.stringify(result));

    if (result.errors.length > 0) {
      console.error("[DEBUG] session errors:", result.errors);
      this.sendEvent(new OutputEvent(`Errors:\n${result.errors.join("\n")}`, "stderr"));
      this.sendEvent(new TerminatedEvent());
      this.sendResponse(response);
      return;
    }

    this.sendResponse(response);
    console.error("[DEBUG] launch response sent, waiting for configurationDone...");

    // Save args — we'll send StoppedEvent after configurationDone
    this.launchArgs = args;
  }

  protected async continueRequest(
    response: DebugProtocol.ContinueResponse,
    args?: DebugProtocol.ContinueArguments,
  ): Promise<void> {
    console.error("[DEBUG] continueRequest called");
    const result = await this.session.continue();
    console.error("[DEBUG] continue result:", JSON.stringify(result), "finished:", this.session.isFinished());
    this.sendPendingErrors();

    if (result?.stopped) {
      this.sendEvent(new StoppedEvent("breakpoint", this.threadId));
    } else if (this.session.isFinished()) {
      this.sendEvent(new TerminatedEvent());
    }

    this.sendResponse(response);
  }

  protected async nextRequest(response: DebugProtocol.NextResponse, args?: DebugProtocol.NextArguments): Promise<void> {
    console.error("[DEBUG] nextRequest called");
    const result = await this.session.step();
    console.error("[DEBUG] step result:", JSON.stringify(result), "finished:", this.session.isFinished());
    this.sendPendingErrors();

    if (result) {
      if (this.session.isFinished()) {
        this.sendEvent(new TerminatedEvent());
      } else {
        this.sendEvent(new StoppedEvent("step", this.threadId));
      }
    }

    this.sendResponse(response);
  }

  protected async stepInRequest(
    response: DebugProtocol.StepInResponse,
    args?: DebugProtocol.StepInArguments,
  ): Promise<void> {
    const result = await this.session.step();

    if (result) {
      if (this.session.isFinished()) {
        this.sendEvent(new TerminatedEvent());
      } else {
        this.sendEvent(new StoppedEvent("step", this.threadId));
      }
    }

    this.sendResponse(response);
  }

  protected async stepOutRequest(
    response: DebugProtocol.StepOutResponse,
    args?: DebugProtocol.StepOutArguments,
  ): Promise<void> {
    const result = await this.session.step();

    if (result) {
      if (this.session.isFinished()) {
        this.sendEvent(new TerminatedEvent());
      } else {
        this.sendEvent(new StoppedEvent("step", this.threadId));
      }
    }

    this.sendResponse(response);
  }

  protected async setBreakPointsRequest(
    response: DebugProtocol.SetBreakpointsResponse,
    args: DebugProtocol.SetBreakpointsArguments,
  ): Promise<void> {
    const breakpoints: DebugProtocol.Breakpoint[] = [];

    this.session.removeAllBreakpoints();

    for (const bp of args.breakpoints ?? []) {
      this.session.setBreakpoint(bp.line);
      breakpoints.push({
        verified: true,
        line: bp.line,
      } as DebugProtocol.Breakpoint);
    }

    response.body = { breakpoints };
    this.sendResponse(response);
  }

  protected async stackTraceRequest(
    response: DebugProtocol.StackTraceResponse,
    args?: DebugProtocol.StackTraceArguments,
  ): Promise<void> {
    const line = this.session.getCurrentLine();
    console.error("[DEBUG] stackTraceRequest called, currentLine:", line);

    const frame: StackFrame = {
      id: this.threadId,
      name: "IC10",
      line: line,
      column: 0,
      source: new Source("IC10", this.programPath),
    };

    response.body = {
      stackFrames: [frame],
      totalFrames: 1,
    };

    this.sendResponse(response);
  }

  protected scopesRequest(response: DebugProtocol.ScopesResponse, args?: DebugProtocol.ScopesArguments): void {
    console.error("[DEBUG] scopesRequest called");
    response.body = {
      scopes: [
        {
          name: "Registers",
          variablesReference: 1,
          expensive: false,
        },
        {
          name: "Devices",
          variablesReference: 2,
          expensive: false,
        },
        {
          name: "Aliases",
          variablesReference: 3,
          expensive: false,
        },
      ],
    };

    this.sendResponse(response);
  }

  protected async variablesRequest(
    response: DebugProtocol.VariablesResponse,
    args: DebugProtocol.VariablesArguments,
  ): Promise<void> {
    console.error("[DEBUG] variablesRequest called, ref:", args.variablesReference);
    if (args.variablesReference === 1) {
      const registers = this.session.getRegisters();
      console.error("[DEBUG] registers:", Object.keys(registers).length, "entries");
      response.body = {
        variables: Object.entries(registers).map(([name, value]) => ({
          name,
          value: String(value),
          type: "number",
          variablesReference: 0,
        })),
      };
    } else if (args.variablesReference === 2) {
      const devices = this.session.getDevices();
      const variables: DebugProtocol.Variable[] = [];

      for (const [name, props] of Object.entries(devices)) {
        const propsRef = this.createVariableObject(props);
        variables.push({
          name,
          value: `{${Object.keys(props).length} properties}`,
          type: "object",
          variablesReference: propsRef,
        });
      }

      response.body = { variables };
    } else if (args.variablesReference === 3) {
      const aliases = this.session.getAliases();
      response.body = {
        variables: Object.entries(aliases).map(([name, value]) => ({
          name,
          value: `"${value}"`,
          type: "string",
          variablesReference: 0,
        })),
      };
    } else if (this.variableObjects.has(args.variablesReference)) {
      // Nested object lookup (e.g. device properties)
      const obj = this.variableObjects.get(args.variablesReference);
      if (obj) {
        response.body = {
          variables: Object.entries(obj).map(([name, value]) => ({
            name,
            value: String(value),
            type: typeof value === "number" ? "number" : "string",
            variablesReference: 0,
          })),
        };
      }
    }

    this.sendResponse(response);
  }

  private variableObjects: Map<number, Record<string, any>> = new Map();
  private nextVarRef = 100;

  private createVariableObject(obj: Record<string, any>): number {
    const ref = this.nextVarRef++;
    this.variableObjects.set(ref, obj);
    return ref;
  }

  private sendPendingErrors(): void {
    const errors = this.session.drainPendingErrors();
    for (const msg of errors) {
      this.sendEvent(new OutputEvent(msg + "\n", "console"));
    }
  }
}
