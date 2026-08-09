// IC10 Debug Adapter - implements Debug Adapter Protocol for IC10 debugging
// Handles stepping, breakpoints, and variable inspection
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

// Launch arguments interface
interface LaunchArgs extends DebugProtocol.LaunchRequestArguments {
  program: string;
  environment?: string;
  stopOnEntry?: boolean;
  trace?: boolean;
}

// Variable reference IDs for scope types
const SCOPE_REFERENCES = {
  REGISTERS: 1,
  DEVICES: 2,
  ALIASES: 3,
} as const;

// Starting ID for nested variable objects (device properties)
const NESTED_VAR_START_ID = 100;

export class IC10DebugAdapter extends DebugSession {
  private session: IC10DebugSession = new IC10DebugSession();
  private threadId = 1;
  private programPath = "";
  private launchArgs: LaunchArgs | null = null;
  private configurationDone = false;

  // Storage for nested variable objects (device properties)
  private variableObjects: Map<number, Record<string, any>> = new Map();
  private nextVarRef = NESTED_VAR_START_ID;

  constructor() {
    super();
    // VS Code uses 1-based line/column numbers
    this.setDebuggerLinesStartAt1(true);
    this.setDebuggerColumnsStartAt1(true);
  }

  // Return list of threads (only one for IC10)
  protected threadsRequest(response: DebugProtocol.ThreadsResponse): void {
    response.body = {
      threads: [new Thread(this.threadId, "IC10")],
    };
    this.sendResponse(response);
  }

  // Initialize debug session capabilities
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

  // Called when VS Code is ready to receive events
  protected async configurationDoneRequest(
    response: DebugProtocol.ConfigurationDoneResponse,
    args: DebugProtocol.ConfigurationDoneArguments,
  ): Promise<void> {
    console.error("[DEBUG] configurationDoneRequest called");
    this.configurationDone = true;
    this.sendResponse(response);

    // Send initial stopped event based on launch args
    if (this.launchArgs) {
      if (this.launchArgs.stopOnEntry) {
        console.error("[DEBUG] sending StoppedEvent(entry) after configDone");
        this.sendPendingErrors();
        this.sendEvent(new StoppedEvent("entry", this.threadId));
      } else {
        // Auto-continue and check for breakpoints
        const continueResult = await this.session.continue();
        this.sendPendingErrors();
        if (continueResult?.stopped) {
          this.sendEvent(new StoppedEvent("breakpoint", this.threadId));
        } else if (this.session.isFinished()) {
          this.sendEvent(new TerminatedEvent());
        }
      }
      this.launchArgs = null;
    }
  }

  // Start debugging session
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

    // Resolve environment file path - use default if not specified
    const envPath = args.environment ?? this.getDefaultEnvPath(args.program);
    console.error("[DEBUG] resolved envPath:", envPath, "env exists:", fs.existsSync(envPath));

    // Initialize debug session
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

    // Store launch args for configurationDone handler
    this.launchArgs = args;
  }

  // Get default environment path based on program path
  private getDefaultEnvPath(programPath: string): string {
    const dir = path.dirname(programPath);
    const base = path.basename(programPath, ".ic10");
    return path.join(dir, `${base}.ic.json`);
  }

  // Continue execution until breakpoint or end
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

  // Step over - execute one instruction
  protected async nextRequest(response: DebugProtocol.NextResponse, args?: DebugProtocol.NextArguments): Promise<void> {
    console.error("[DEBUG] nextRequest called");
    await this.executeStep(response, "step");
  }

  // Step into - execute one instruction (same as step over for IC10)
  protected async stepInRequest(
    response: DebugProtocol.StepInResponse,
    args?: DebugProtocol.StepInArguments,
  ): Promise<void> {
    await this.executeStep(response, "step");
  }

  // Step out - execute one instruction (same as step over for IC10)
  protected async stepOutRequest(
    response: DebugProtocol.StepOutResponse,
    args?: DebugProtocol.StepOutArguments,
  ): Promise<void> {
    await this.executeStep(response, "step");
  }

  // Execute a single step and send appropriate event
  private async executeStep(response: DebugProtocol.Response, reason: string): Promise<void> {
    const result = await this.session.step();
    console.error("[DEBUG] step result:", JSON.stringify(result), "finished:", this.session.isFinished());
    this.sendPendingErrors();

    if (result) {
      if (this.session.isFinished()) {
        this.sendEvent(new TerminatedEvent());
      } else {
        this.sendEvent(new StoppedEvent(reason, this.threadId));
      }
    }

    this.sendResponse(response);
  }

  // Set breakpoints
  protected async setBreakPointsRequest(
    response: DebugProtocol.SetBreakpointsResponse,
    args: DebugProtocol.SetBreakpointsArguments,
  ): Promise<void> {
    const breakpoints: DebugProtocol.Breakpoint[] = [];

    // Clear all existing breakpoints
    this.session.removeAllBreakpoints();

    // Add new breakpoints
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

  // Return stack trace (single frame for IC10)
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

  // Return available scopes (Registers, Devices, Aliases)
  protected scopesRequest(response: DebugProtocol.ScopesResponse, args?: DebugProtocol.ScopesArguments): void {
    console.error("[DEBUG] scopesRequest called");
    response.body = {
      scopes: [
        {
          name: "Registers",
          variablesReference: SCOPE_REFERENCES.REGISTERS,
          expensive: false,
        },
        {
          name: "Devices",
          variablesReference: SCOPE_REFERENCES.DEVICES,
          expensive: false,
        },
        {
          name: "Aliases",
          variablesReference: SCOPE_REFERENCES.ALIASES,
          expensive: false,
        },
      ],
    };

    this.sendResponse(response);
  }

  // Return variables for a given scope
  protected async variablesRequest(
    response: DebugProtocol.VariablesResponse,
    args: DebugProtocol.VariablesArguments,
  ): Promise<void> {
    console.error("[DEBUG] variablesRequest called, ref:", args.variablesReference);

    const { variablesReference } = args;

    if (variablesReference === SCOPE_REFERENCES.REGISTERS) {
      // Return register values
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
    } else if (variablesReference === SCOPE_REFERENCES.DEVICES) {
      // Return device list with nested property references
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
    } else if (variablesReference === SCOPE_REFERENCES.ALIASES) {
      // Return alias values
      const aliases = this.session.getAliases();
      response.body = {
        variables: Object.entries(aliases).map(([name, value]) => ({
          name,
          value: `"${value}"`,
          type: "string",
          variablesReference: 0,
        })),
      };
    } else if (this.variableObjects.has(variablesReference)) {
      // Return nested object properties (e.g., device properties)
      const obj = this.variableObjects.get(variablesReference);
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

  // Create a reference to a nested variable object
  private createVariableObject(obj: Record<string, any>): number {
    const ref = this.nextVarRef++;
    this.variableObjects.set(ref, obj);
    return ref;
  }

  // Send any pending error messages from the session
  private sendPendingErrors(): void {
    const errors = this.session.drainPendingErrors();
    for (const msg of errors) {
      this.sendEvent(new OutputEvent(`${msg}\n`, "console"));
    }
  }
}
