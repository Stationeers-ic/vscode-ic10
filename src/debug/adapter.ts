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
}

const SCOPE_REFERENCES = {
  REGISTERS: 1,
  DEVICES: 2,
  ALIASES: 3,
} as const;

export class IC10DebugAdapter extends DebugSession {
  private session: IC10DebugSession = new IC10DebugSession();
  private activeThreadId: number = 0;
  private programPath = "";
  private variableObjects = new Map<number, Record<string, any>>();
  private nextVarRef = 100;

  constructor() {
    super();
    this.setDebuggerLinesStartAt1(true);
    this.setDebuggerColumnsStartAt1(true);
  }

  protected threadsRequest(response: DebugProtocol.ThreadsResponse): void {
    const chipIds = this.session.getChipIds();
    const mainId = this.session.getMainChipId();

    const threads = chipIds.map((id) => {
      const isMain = id === mainId;
      const prefab = this.session.getChipPrefab(id);
      const name = isMain ? `Chip ${id} (${prefab}) [Main]` : `Chip ${id} (${prefab})`;
      return new Thread(id, name);
    });

    response.body = { threads };
    this.sendResponse(response);
  }

  protected async initializeRequest(response: DebugProtocol.InitializeResponse): Promise<void> {
    response.body = {
      supportsSteppingGranularity: false,
      supportsConditionalBreakpoints: true,
      supportsConfigurationDoneRequest: true,
      supportsEvaluateForHovers: true,
    };
    this.sendResponse(response);
    this.sendEvent(new InitializedEvent());
  }

  protected async configurationDoneRequest(
    response: DebugProtocol.ConfigurationDoneResponse,
    _args: DebugProtocol.ConfigurationDoneArguments,
  ): Promise<void> {
    this.sendResponse(response);
    this.sendEvent(new StoppedEvent("entry", this.activeThreadId));
  }

  protected async launchRequest(response: DebugProtocol.LaunchResponse, args: LaunchArgs): Promise<void> {
    this.programPath = args.program;

    // Resolve env path
    const envPath = args.environment ?? this.getDefaultEnvPath(args.program);

    // Start session
    const result = await this.session.start(args.program, envPath);

    if (result.errors.length > 0) {
      this.sendEvent(new OutputEvent(`Errors:\n${result.errors.join("\n")}`, "stderr"));
      this.sendEvent(new TerminatedEvent());
      this.sendResponse(response);
      return;
    }

    this.activeThreadId = this.session.getMainChipId();

    this.sendResponse(response);
  }

  private getDefaultEnvPath(programPath: string): string {
    const dir = path.dirname(programPath);
    const base = path.basename(programPath, ".ic10");
    return path.join(dir, `${base}.ic.json`);
  }

  protected async continueRequest(
    response: DebugProtocol.ContinueResponse,
    _args?: DebugProtocol.ContinueArguments,
  ): Promise<void> {
    const result = await this.session.continue();

    if (result) {
      this.sendEnv(result.env);
      this.sendErrors(result.errors);

      if (result.stopped) {
        this.sendEvent(new StoppedEvent("breakpoint", this.activeThreadId));
      } else if (this.session.isFinished()) {
        this.sendEvent(new TerminatedEvent());
      }
    }

    this.sendResponse(response);
  }

  protected async nextRequest(
    response: DebugProtocol.NextResponse,
    _args?: DebugProtocol.NextArguments,
  ): Promise<void> {
    await this.executeStep(response);
  }

  protected async stepInRequest(
    response: DebugProtocol.StepInResponse,
    _args?: DebugProtocol.StepInArguments,
  ): Promise<void> {
    await this.executeStep(response);
  }

  protected async stepOutRequest(
    response: DebugProtocol.StepOutResponse,
    _args?: DebugProtocol.StepOutArguments,
  ): Promise<void> {
    await this.executeStep(response);
  }

  private async executeStep(response: DebugProtocol.Response): Promise<void> {
    const result = await this.session.step();

    if (result) {
      this.sendEnv(result.env);
      this.sendErrors(result.errors);

      if (this.session.isFinished()) {
        this.sendEvent(new TerminatedEvent());
      } else {
        this.sendEvent(new StoppedEvent("step", this.activeThreadId));
      }
    }

    this.sendResponse(response);
  }

  protected async setBreakPointsRequest(
    response: DebugProtocol.SetBreakpointsResponse,
    args: DebugProtocol.SetBreakpointsArguments,
  ): Promise<void> {
    this.session.removeAllBreakpoints();
    const breakpoints: DebugProtocol.Breakpoint[] = [];

    for (const bp of args.breakpoints ?? []) {
      this.session.setBreakpoint(bp.line, bp.condition);
      breakpoints.push({ verified: true, line: bp.line } as DebugProtocol.Breakpoint);
    }

    response.body = { breakpoints };
    this.sendResponse(response);
  }

  protected async stackTraceRequest(
    response: DebugProtocol.StackTraceResponse,
    _args?: DebugProtocol.StackTraceArguments,
  ): Promise<void> {
    const line = this.session.getCurrentLine();
    const mainId = this.session.getMainChipId();
    const isMain = this.activeThreadId === mainId;
    const prefab = this.session.getChipPrefab(this.activeThreadId);
    const frameName = isMain ? `Chip ${this.activeThreadId} (${prefab}) [Main]` : `Chip ${this.activeThreadId} (${prefab})`;

    const frame: StackFrame = {
      id: this.activeThreadId,
      name: frameName,
      line,
      column: 0,
      source: new Source("IC10", this.programPath),
    };

    response.body = { stackFrames: [frame], totalFrames: 1 };
    this.sendResponse(response);
  }

  protected scopesRequest(response: DebugProtocol.ScopesResponse, _args?: DebugProtocol.ScopesArguments): void {
    response.body = {
      scopes: [
        { name: "Registers", variablesReference: SCOPE_REFERENCES.REGISTERS, expensive: false },
        { name: "Devices", variablesReference: SCOPE_REFERENCES.DEVICES, expensive: false },
        { name: "Aliases", variablesReference: SCOPE_REFERENCES.ALIASES, expensive: false },
      ],
    };
    this.sendResponse(response);
  }

  protected async variablesRequest(
    response: DebugProtocol.VariablesResponse,
    args: DebugProtocol.VariablesArguments,
  ): Promise<void> {
    const { variablesReference } = args;

    if (variablesReference === SCOPE_REFERENCES.REGISTERS) {
      const registers = this.session.getRegisters();
      response.body = {
        variables: Object.entries(registers).map(([name, value]) => ({
          name,
          value: String(value),
          type: "number",
          variablesReference: 0,
        })),
      };
    } else if (variablesReference === SCOPE_REFERENCES.DEVICES) {
      const devices = this.session.getDevices();
      const variables: DebugProtocol.Variable[] = [];

      for (const [name, props] of Object.entries(devices)) {
        const ref = this.nextVarRef++;
        this.variableObjects.set(ref, props);
        variables.push({
          name,
          value: `{${Object.keys(props).length} properties}`,
          type: "object",
          variablesReference: ref,
        });
      }

      response.body = { variables };
    } else if (variablesReference === SCOPE_REFERENCES.ALIASES) {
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

  protected evaluateRequest(response: DebugProtocol.EvaluateResponse, args: DebugProtocol.EvaluateArguments): void {
    const expr = args.expression.trim();

    if (args.context === "repl") {
      const lower = expr.toLowerCase();

      if (lower === "registers" || lower === "regs") {
        const regs = this.session.getRegisters();
        const lines = Object.entries(regs).map(([k, v]) => `  ${k} = ${v}`);
        response.body = { result: `Registers:\n${lines.join("\n")}`, variablesReference: 0 };
      } else if (lower === "devices" || lower === "devs") {
        const devices = this.session.getDevices();
        const lines: string[] = [];
        for (const [name, props] of Object.entries(devices)) {
          const propEntries = Object.entries(props)
            .map(([k, v]) => `${k}: ${v}`)
            .join(", ");
          lines.push(`  ${name} = {${propEntries}}`);
        }
        response.body = { result: `Devices:\n${lines.join("\n")}`, variablesReference: 0 };
      } else if (lower === "aliases") {
        const aliases = this.session.getAliases();
        const lines = Object.entries(aliases).map(([k, v]) => `  ${k} = ${v}`);
        response.body = { result: `Aliases:\n${lines.join("\n")}`, variablesReference: 0 };
      } else {
        const value = this.resolveExpression(expr);
        if (value !== null) {
          response.body = { result: String(value), variablesReference: 0 };
        } else {
          response.body = { result: `Unknown: ${expr}`, variablesReference: 0 };
        }
      }
    } else {
      const value = this.resolveExpression(expr);
      if (value !== null) {
        const type = typeof value === "number" ? "number" : typeof value === "object" ? "object" : "string";
        const result = type === "object" ? JSON.stringify(value) : String(value);
        response.body = { result, type, variablesReference: 0 };
      } else {
        response.body = { result: "undefined", variablesReference: 0 };
      }
    }

    this.sendResponse(response);
  }

  private resolveExpression(expr: string): any {
    const key = expr.trim();

    // Register lookup
    const regs = this.session.getRegisters();
    if (key in regs) return regs[key];

    // Alias lookup
    const aliases = this.session.getAliases();
    if (key in aliases) return aliases[key];

    // Device property: d0.Temperature or db:Temperature
    const devMatch = key.match(/^([a-z]\w*)[.:](.+)$/i);
    if (devMatch) {
      const devices = this.session.getDevices();
      const devName = devMatch[1].toLowerCase();
      const propName = devMatch[2];
      const device = devices[devName] ?? devices[devMatch[1]];
      if (device && propName in device) return device[propName];
    }

    return null;
  }

  private sendEnv(_env: any): void {
    // Environment is available via getDevices/getRegisters/getAliases
  }

  private sendErrors(errors: string[]): void {
    for (const msg of errors) {
      this.sendEvent(new OutputEvent(`${msg}\n`, "console"));
    }
  }
}
