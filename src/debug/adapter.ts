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

import { extensionLocale, setExtensionLocale, t } from "../i18n";
import { buildInstructionMarkdown } from "../lsp/documentation";
import { findEnvForChip } from "../lsp/helpers";
import type { IcxConsoleOutput } from "./icx-console";
import { IC10DebugSession, type SourceStepKind } from "./session";

interface LaunchArgs extends DebugProtocol.LaunchRequestArguments {
  program: string;
  ic10Program?: string;
  environment?: string;
  stopOnEntry?: boolean;
  icxSource?: string;
  icxManifest?: string;
  icxHousing?: string;
  locale?: string;
}

// Per-thread scope references: each chip gets its own scope range
// Chip 1: 1000-1999, Chip 2: 2000-2999, etc. Main chip uses offset 0.
const SCOPE_REGISTERS = 1;
const SCOPE_DEVICES = 2;
const SCOPE_ALIASES = 3;
const SCOPE_NETWORK = 4;
const SCOPE_DEFINES = 5;
const SCOPE_STACK = 6;

export class IC10DebugAdapter extends DebugSession {
  public static workspaceChipFilesProvider: ((resourcePath: string) => Promise<string[]>) | undefined;
  public static workspaceTrustedProvider: (() => boolean) | undefined;
  public static pluginDownloadDirectoryProvider: ((environmentDirectory: string) => string) | undefined;

  private session: IC10DebugSession;
  private activeThreadId: number = 0;
  private programPath = "";
  private variableObjects = new Map<number, Record<string, any>>();
  private nextVarRef = 100;
  private configurationDone = false;
  private launchCompleted = false;
  private executionStarted = false;
  private stopOnEntry = true;
  private continuing = false;
  private pauseRequested = false;
  private executionVersion = 0;
  private disposed = false;

  private getScopeOffset(threadId: number): number {
    return threadId * 1000;
  }

  constructor() {
    super();
    this.session = new IC10DebugSession({
      workspaceTrusted: () => IC10DebugAdapter.workspaceTrustedProvider?.() ?? false,
      sharedPluginDirectory: (environmentDirectory) =>
        IC10DebugAdapter.pluginDownloadDirectoryProvider?.(environmentDirectory) ??
        path.resolve(environmentDirectory, "plugins"),
    });
    this.setDebuggerLinesStartAt1(true);
    this.setDebuggerColumnsStartAt1(true);
    this.session.onConsoleOutput((output) => this.sendConsoleOutput(output));
  }

  protected threadsRequest(response: DebugProtocol.ThreadsResponse): void {
    const chipIds = this.session.getChipIds();
    const mainId = this.session.getMainChipId();

    const threads = chipIds.map((id) => {
      const isMain = id === mainId;
      const prefab = this.session.getChipPrefab(id);
      const name = isMain ? `Chip ${id} (${prefab}) [${t("main")}]` : `Chip ${id} (${prefab})`;
      return new Thread(id, name);
    });

    response.body = { threads };
    this.sendResponse(response);
  }

  protected async initializeRequest(response: DebugProtocol.InitializeResponse): Promise<void> {
    response.body = {
      supportsSteppingGranularity: true,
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
    this.configurationDone = true;
    this.sendResponse(response);
    await this.startExecutionIfReady();
  }

  protected async launchRequest(response: DebugProtocol.LaunchResponse, args: LaunchArgs): Promise<void> {
    this.programPath = args.program;
    const executablePath = args.ic10Program ?? args.program;
    this.stopOnEntry = args.stopOnEntry ?? true;
    setExtensionLocale(args.locale);

    try {
      // Resolve env path - use provided environment if it exists, otherwise search
      let envPath = args.environment;
      if (!envPath || !fs.existsSync(envPath)) {
        envPath = this.getDefaultEnvPath(executablePath);
      }

      let workspaceChipFiles: string[] = [];
      try {
        workspaceChipFiles = (await IC10DebugAdapter.workspaceChipFilesProvider?.(envPath)) ?? [];
      } catch (error) {
        console.warn("Could not list workspace IC10 files", error);
      }

      // Start session
      const icxSource =
        args.icxSource && args.icxManifest && args.icxHousing
          ? { sourcePath: args.icxSource, manifestPath: args.icxManifest, housing: args.icxHousing }
          : undefined;
      const result = await this.session.start(
        executablePath,
        envPath,
        workspaceChipFiles,
        icxSource,
        args.locale ?? "en",
      );

      if (result.errors.length > 0) {
        this.launchCompleted = false;
        this.configurationDone = false;
        this.executionStarted = false;
        this.continuing = false;
        this.sendEvent(new OutputEvent(`${t("errors")}:\n${result.errors.join("\n")}`, "stderr"));
        this.sendResponse(response);
        this.sendEvent(new TerminatedEvent());
        return;
      }

      this.activeThreadId = this.session.getMainChipId();
      this.launchCompleted = true;
      this.sendResponse(response);
      await this.startExecutionIfReady();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.launchCompleted = false;
      this.configurationDone = false;
      this.executionStarted = false;
      this.continuing = false;
      response.success = false;
      response.message = message;
      this.sendEvent(new OutputEvent(`${t("debugLaunchFailed", { message })}\n`, "stderr"));
      this.sendResponse(response);
      this.sendEvent(new TerminatedEvent());
    }
  }

  private async startExecutionIfReady(): Promise<void> {
    if (!this.configurationDone || !this.launchCompleted || this.executionStarted) return;
    this.executionStarted = true;

    if (this.stopOnEntry) {
      this.sendEvent(new StoppedEvent("entry", this.activeThreadId));
    } else {
      this.continueExecution();
    }
  }

  private getDefaultEnvPath(programPath: string): string {
    const dir = path.dirname(programPath);
    return findEnvForChip(programPath, dir);
  }

  protected continueRequest(response: DebugProtocol.ContinueResponse, _args?: DebugProtocol.ContinueArguments): void {
    response.body = { allThreadsContinued: true };
    this.sendResponse(response);
    this.continueExecution();
  }

  private continueExecution(): void {
    if (this.continuing || this.disposed) return;
    this.continuing = true;
    this.pauseRequested = false;
    const execution = ++this.executionVersion;
    void this.runContinue(execution);
  }

  private async runContinue(execution: number): Promise<void> {
    try {
      const result = await this.session.continue(
        () => this.pauseRequested || execution !== this.executionVersion || this.disposed,
      );
      if (execution !== this.executionVersion || this.disposed) return;

      if (!result) {
        this.sendEvent(new TerminatedEvent());
        return;
      }

      this.sendErrors(result.errors);
      if (result.stopped) {
        if (result.chipId !== undefined) this.activeThreadId = result.chipId;
        const reason = result.reason === "yield" ? "yield" : result.reason === "pause" ? "pause" : "breakpoint";
        this.sendEvent(new StoppedEvent(reason, this.activeThreadId));
      } else {
        this.sendEvent(new TerminatedEvent());
      }
    } catch (error) {
      if (execution !== this.executionVersion || this.disposed) return;
      const message = error instanceof Error ? error.message : String(error);
      this.sendEvent(new OutputEvent(`${t("debugExecutionFailed", { message })}\n`, "stderr"));
      this.sendEvent(new TerminatedEvent());
    } finally {
      if (execution === this.executionVersion) this.continuing = false;
    }
  }

  protected pauseRequest(response: DebugProtocol.PauseResponse, _args?: DebugProtocol.PauseArguments): void {
    this.pauseRequested = true;
    this.sendResponse(response);
  }

  protected async disconnectRequest(
    response: DebugProtocol.DisconnectResponse,
    _args?: DebugProtocol.DisconnectArguments,
  ): Promise<void> {
    this.disposed = true;
    this.pauseRequested = true;
    this.executionVersion++;
    this.continuing = false;
    try {
      await this.session.dispose();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.sendEvent(new OutputEvent(`${t("debugExecutionFailed", { message })}\n`, "stderr"));
    }
    this.sendResponse(response);
    this.sendEvent(new TerminatedEvent());
  }

  protected async nextRequest(
    response: DebugProtocol.NextResponse,
    _args?: DebugProtocol.NextArguments,
  ): Promise<void> {
    await this.executeStep(response, "next");
  }

  protected async stepInRequest(
    response: DebugProtocol.StepInResponse,
    _args?: DebugProtocol.StepInArguments,
  ): Promise<void> {
    await this.executeStep(response, "in");
  }

  protected async stepOutRequest(
    response: DebugProtocol.StepOutResponse,
    _args?: DebugProtocol.StepOutArguments,
  ): Promise<void> {
    await this.executeStep(response, "out");
  }

  private async executeStep(response: DebugProtocol.Response, kind: SourceStepKind = "in"): Promise<void> {
    if (this.continuing) {
      response.success = false;
      response.message = t("pauseBeforeStep");
      this.sendResponse(response);
      return;
    }

    this.pauseRequested = false;
    try {
      const result = this.session.stepSourceLine
        ? await this.session.stepSourceLine(kind, () => this.pauseRequested || this.disposed)
        : await this.session.step();

      if (!result) {
        this.sendResponse(response);
        this.sendEvent(new TerminatedEvent());
        return;
      }

      this.sendErrors(result.errors);
      if (result.chipId !== undefined) this.activeThreadId = result.chipId;
      this.sendResponse(response);
      const finished = result.finished === true || (result.halted !== true && this.session.isFinished());
      if (finished) {
        this.sendEvent(new TerminatedEvent());
      } else {
        const reason = "stoppedReason" in result && result.stoppedReason ? result.stoppedReason : "step";
        this.sendEvent(new StoppedEvent(reason, this.activeThreadId));
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      response.success = false;
      response.message = message;
      this.sendResponse(response);
      this.sendEvent(new OutputEvent(`${t("debugStepFailed", { message })}\n`, "stderr"));
      this.sendEvent(new TerminatedEvent());
    }
  }

  protected async setBreakPointsRequest(
    response: DebugProtocol.SetBreakpointsResponse,
    args: DebugProtocol.SetBreakpointsArguments,
  ): Promise<void> {
    const breakpoints = this.session.setBreakpoints(
      args.source.path ?? this.programPath,
      (args.breakpoints ?? []).map((breakpoint) => ({ line: breakpoint.line, condition: breakpoint.condition })),
    );
    response.body = { breakpoints };
    this.sendResponse(response);
  }

  protected stackTraceRequest(
    response: DebugProtocol.StackTraceResponse,
    args?: DebugProtocol.StackTraceArguments,
  ): void {
    const threadId = args?.threadId ?? this.session.getMainChipId();
    const location = this.session.getCurrentLocation(threadId);
    const prefab = this.session.getChipPrefab(threadId);

    const frame: StackFrame = {
      id: threadId,
      name: `Chip ${threadId} (${prefab})`,
      line: location.line,
      column: location.column,
      source: new Source(`IC10 - Chip ${threadId}`, location.path || this.programPath),
    };

    response.body = { stackFrames: [frame], totalFrames: 1 };
    this.sendResponse(response);
  }

  protected scopesRequest(response: DebugProtocol.ScopesResponse, _args?: DebugProtocol.ScopesArguments): void {
    const threadId = this.activeThreadId;
    const offset = this.getScopeOffset(threadId);

    response.body = {
      scopes: [
        { name: t("registers"), variablesReference: offset + SCOPE_REGISTERS, expensive: false },
        { name: t("devices"), variablesReference: offset + SCOPE_DEVICES, expensive: false },
        { name: t("aliases"), variablesReference: offset + SCOPE_ALIASES, expensive: false },
        { name: t("defines"), variablesReference: offset + SCOPE_DEFINES, expensive: false },
        { name: t("stack"), variablesReference: offset + SCOPE_STACK, expensive: false },
        { name: t("network"), variablesReference: offset + SCOPE_NETWORK, expensive: false },
      ],
    };
    this.sendResponse(response);
  }

  protected async variablesRequest(
    response: DebugProtocol.VariablesResponse,
    args: DebugProtocol.VariablesArguments,
  ): Promise<void> {
    const { variablesReference } = args;

    // Determine which chip this scope belongs to
    const threadId = Math.floor(variablesReference / 1000);
    const scopeId = variablesReference % 1000;
    const chipId = threadId || this.session.getMainChipId();

    if (scopeId === SCOPE_REGISTERS) {
      const registers = this.session.getRegisters(chipId);
      const aliases = this.session.getAliases(chipId);
      const aliasesByRegister = new Map<string, string[]>();
      for (const [alias, target] of Object.entries(aliases)) {
        aliasesByRegister.set(target, [...(aliasesByRegister.get(target) ?? []), alias]);
      }
      response.body = {
        variables: Object.entries(registers).map(([name, value]) => {
          const names = aliasesByRegister.get(name) ?? [];
          return {
            name: names.length > 0 ? `${name} (${names.join(", ")})` : name,
            value: String(value),
            type: "number",
            variablesReference: 0,
          };
        }),
      };
    } else if (scopeId === SCOPE_DEVICES) {
      const devices = this.session.getDevices(chipId);
      const variables: DebugProtocol.Variable[] = [];
      for (const [name, props] of Object.entries(devices)) {
        const ref = this.nextVarRef++;
        this.variableObjects.set(ref, props);
        variables.push({
          name,
          value: `{${Object.keys(props).length} ${t("properties")}}`,
          type: "object",
          variablesReference: ref,
        });
      }
      response.body = { variables };
    } else if (scopeId === SCOPE_ALIASES) {
      const aliases = this.session.getAliases(chipId);
      const registers = this.session.getRegisters(chipId);
      response.body = {
        variables: Object.entries(aliases).map(([name, value]) => ({
          name,
          value: value in registers ? `${value} = ${registers[value]}` : `"${value}"`,
          type: "string",
          variablesReference: 0,
        })),
      };
    } else if (scopeId === SCOPE_DEFINES) {
      const defines = this.session.getDefines(chipId);
      response.body = {
        variables: Object.entries(defines).map(([name, { type, value }]) => ({
          name,
          value: `[${type}] ${value}`,
          type: "string",
          variablesReference: 0,
        })),
      };
    } else if (scopeId === SCOPE_STACK) {
      const stack = this.session.getStack(chipId);
      const variables: DebugProtocol.Variable[] = [];
      variables.push({
        name: "sp",
        value: String(stack.sp),
        type: "number",
        variablesReference: 0,
      });
      variables.push({
        name: "stack_length",
        value: String(stack.stackLength),
        type: "number",
        variablesReference: 0,
      });
      const ref = this.nextVarRef++;
      const stackValues: Record<string, number> = {};
      for (let i = 0; i < stack.stackLength; i++) {
        const val = stack.values[`[${i}]`] ?? 0;
        stackValues[`[${i}]${i === stack.sp ? " ← sp" : ""}`] = val;
      }
      this.variableObjects.set(ref, stackValues);
      variables.push({
        name: "memory",
        value: `{${stack.stackLength} ${t("slots")}}`,
        type: "object",
        variablesReference: ref,
      });
      response.body = { variables };
    } else if (scopeId === SCOPE_NETWORK) {
      const networks = this.session.getNetworkProps(chipId);
      const variables: DebugProtocol.Variable[] = [];
      for (const [netId, props] of Object.entries(networks)) {
        const ref = this.nextVarRef++;
        this.variableObjects.set(ref, props);
        variables.push({
          name: netId,
          value: `{${Object.keys(props).length} ${t("properties")}}`,
          type: "object",
          variablesReference: ref,
        });
      }
      response.body = { variables };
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
    const chipId = this.activeThreadId;

    if (args.context === "hover") {
      const icxVariable = this.session.getIcxVariableValue(expr, chipId);
      if (icxVariable) {
        const isArray = Array.isArray(icxVariable.value);
        const value = isArray ? JSON.stringify(icxVariable.value) : String(icxVariable.value);
        response.body = {
          result: `${expr} → ${icxVariable.location} = ${value}`,
          type: isArray ? "object" : "number",
          variablesReference: 0,
        };
        this.sendResponse(response);
        return;
      }

      const documentation = buildInstructionMarkdown(expr, extensionLocale());
      if (documentation) {
        response.body = { result: documentation, type: "markdown", variablesReference: 0 };
        this.sendResponse(response);
        return;
      }

      const aliases = this.session.getAliases(chipId);
      const target = aliases[expr];
      if (target) {
        const value = this.resolveExpression(target, chipId);
        const suffix = value !== null && value !== target ? ` = ${String(value)}` : "";
        response.body = { result: `${expr} → ${target}${suffix}`, variablesReference: 0 };
        this.sendResponse(response);
        return;
      }
    }

    if (args.context === "repl") {
      const lower = expr.toLowerCase();

      if (lower === "registers" || lower === "regs") {
        const regs = this.session.getRegisters(chipId);
        const lines = Object.entries(regs).map(([k, v]) => `  ${k} = ${v}`);
        response.body = {
          result: `${t("chipScope", { name: t("registers"), id: chipId })}:\n${lines.join("\n")}`,
          variablesReference: 0,
        };
      } else if (lower === "devices" || lower === "devs") {
        const devices = this.session.getDevices(chipId);
        const lines: string[] = [];
        for (const [name, props] of Object.entries(devices)) {
          const propEntries = Object.entries(props)
            .map(([k, v]) => `${k}: ${v}`)
            .join(", ");
          lines.push(`  ${name} = {${propEntries}}`);
        }
        response.body = {
          result: `${t("chipScope", { name: t("devices"), id: chipId })}:\n${lines.join("\n")}`,
          variablesReference: 0,
        };
      } else if (lower === "aliases") {
        const aliases = this.session.getAliases(chipId);
        const lines = Object.entries(aliases).map(([k, v]) => `  ${k} = ${v}`);
        response.body = {
          result: `${t("chipScope", { name: t("aliases"), id: chipId })}:\n${lines.join("\n")}`,
          variablesReference: 0,
        };
      } else if (lower === "defines" || lower === "defs") {
        const defines = this.session.getDefines(chipId);
        const lines = Object.entries(defines).map(([k, v]) => `  ${k} = [${v.type}] ${v.value}`);
        response.body = {
          result: `${t("chipScope", { name: t("defines"), id: chipId })}:\n${lines.join("\n")}`,
          variablesReference: 0,
        };
      } else if (lower === "stack") {
        const stack = this.session.getStack(chipId);
        const lines: string[] = [`  sp = ${stack.sp}`, `  stack_length = ${stack.stackLength}`];
        for (let i = 0; i < stack.stackLength; i++) {
          const val = stack.values[`[${i}]`] ?? 0;
          const marker = i === stack.sp ? " ← sp" : "";
          lines.push(`  [${i}] = ${val}${marker}`);
        }
        response.body = {
          result: `${t("chipScope", { name: t("stack"), id: chipId })}:\n${lines.join("\n")}`,
          variablesReference: 0,
        };
      } else if (lower === "network" || lower === "net") {
        const networks = this.session.getNetworkProps(chipId);
        const lines: string[] = [];
        for (const [netId, props] of Object.entries(networks)) {
          const propEntries = Object.entries(props)
            .map(([k, v]) => `${k}: ${v}`)
            .join(", ");
          lines.push(`  ${netId} = {${propEntries}}`);
        }
        response.body = {
          result: `${t("chipScope", { name: t("network"), id: chipId })}:\n${lines.join("\n")}`,
          variablesReference: 0,
        };
      } else if (lower.startsWith("chip ")) {
        // Switch active thread
        const targetId = parseInt(lower.replace("chip ", ""), 10);
        if (this.session.getChipIds().includes(targetId)) {
          this.activeThreadId = targetId;
          response.body = { result: t("switchedChip", { id: targetId }), variablesReference: 0 };
        } else {
          response.body = { result: t("unknownChip", { id: targetId }), variablesReference: 0 };
        }
      } else {
        const value = this.resolveExpression(expr, chipId);
        if (value !== null) {
          response.body = { result: String(value), variablesReference: 0 };
        } else {
          response.body = { result: t("unknownExpression", { expression: expr }), variablesReference: 0 };
        }
      }
    } else {
      const value = this.resolveExpression(expr, chipId);
      if (value !== null) {
        const type = typeof value === "number" ? "number" : typeof value === "object" ? "object" : "string";
        const result = type === "object" ? JSON.stringify(value) : String(value);
        response.body = { result, type, variablesReference: 0 };
      } else {
        response.body = { result: t("undefined"), variablesReference: 0 };
      }
    }

    this.sendResponse(response);
  }

  private resolveExpression(expr: string, chipId?: number): any {
    const key = expr.trim();
    const id = chipId ?? this.session.getMainChipId();

    const icxVariable = this.session.getIcxVariableValue(key, id);
    if (icxVariable) return icxVariable.value;

    const regs = this.session.getRegisters(id);
    if (key in regs) return regs[key];

    const aliases = this.session.getAliases(id);
    if (key in aliases) {
      const target = aliases[key];
      return target in regs ? regs[target] : target;
    }

    const defines = this.session.getDefines(id);
    if (key in defines) return Number(defines[key].value) || defines[key].value;

    const devMatch = key.match(/^([a-z]\w*)[.:](.+)$/i);
    if (devMatch) {
      const devices = this.session.getDevices(id);
      const devName = devMatch[1].toLowerCase();
      const propName = devMatch[2];
      const device = devices[devName] ?? devices[devMatch[1]];
      if (device && propName in device) return device[propName];
    }

    return null;
  }

  private sendConsoleOutput(output: IcxConsoleOutput): void {
    const event = new OutputEvent(`${output.text}\n`, output.level === "log" ? "stdout" : "stderr");
    Object.assign(event.body, {
      source: new Source(path.basename(output.sourcePath), output.sourcePath),
      line: output.line,
      column: output.column,
    });
    this.sendEvent(event);
  }

  private sendErrors(errors: string[]): void {
    for (const msg of errors) {
      this.sendEvent(new OutputEvent(`${msg}\n`, "console"));
    }
  }
}
