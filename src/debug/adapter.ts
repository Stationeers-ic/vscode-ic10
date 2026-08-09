import * as fs from "node:fs";
import {
  Breakpoint,
  DebugSession,
  InitializedEvent,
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
  stopOnEntry?: boolean;
}

export class IC10DebugAdapter extends DebugSession {
  private session: IC10DebugSession = new IC10DebugSession();
  private threadId = 1;

  protected async initializeRequest(response: DebugProtocol.InitializeResponse): Promise<void> {
    response.body = {
      supportsSteppingGranularity: false,
      supportsConditionalBreakpoints: true,
      supportsConfigurationDoneRequest: true,
    };

    this.sendResponse(response);
    this.sendEvent(new InitializedEvent());
  }

  protected async launchRequest(response: DebugProtocol.LaunchResponse, args: LaunchArgs): Promise<void> {
    const content = fs.readFileSync(args.program, "utf-8");

    await this.session.start(content);

    this.sendResponse(response);

    if (args.stopOnEntry) {
      this.sendEvent(new StoppedEvent("entry", this.threadId));
    } else {
      await this.continueRequest(response as DebugProtocol.ContinueResponse, {} as DebugProtocol.ContinueArguments);
    }
  }

  protected async continueRequest(
    response: DebugProtocol.ContinueResponse,
    args?: DebugProtocol.ContinueArguments,
  ): Promise<void> {
    const result = this.session.continue();

    if (result?.stopped) {
      this.sendEvent(new StoppedEvent("breakpoint", this.threadId));
    } else if (this.session.isFinished()) {
      this.sendEvent(new TerminatedEvent());
    }

    this.sendResponse(response);
  }

  protected async nextRequest(response: DebugProtocol.NextResponse, args?: DebugProtocol.NextArguments): Promise<void> {
    const result = this.session.step();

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
    const result = this.session.step();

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
    const result = this.session.step();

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

    const frame: StackFrame = {
      id: this.threadId,
      name: "IC10",
      line: line,
      column: 0,
      source: new Source("IC10", ""),
    };

    response.body = {
      stackFrames: [frame],
      totalFrames: 1,
    };

    this.sendResponse(response);
  }

  protected scopesRequest(response: DebugProtocol.ScopesResponse, args?: DebugProtocol.ScopesArguments): void {
    response.body = {
      scopes: [
        {
          name: "Registers",
          variablesReference: 1,
          expensive: false,
        },
        {
          name: "Stack",
          variablesReference: 2,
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
    if (args.variablesReference === 1) {
      const registers = this.session.getRegisters();
      response.body = {
        variables: Object.entries(registers).map(([name, value]) => ({
          name,
          value: String(value),
          type: "number",
          variablesReference: 0,
        })),
      };
    } else if (args.variablesReference === 2) {
      const stack = this.session.getStack();
      response.body = {
        variables: stack.map((value, index) => ({
          name: `[${index}]`,
          value: String(value),
          type: "number",
          variablesReference: 0,
        })),
      };
    }

    this.sendResponse(response);
  }
}
