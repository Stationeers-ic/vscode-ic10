import * as fs from "node:fs";
import { Builer, ErrorSeverity, Languages, ValidateIc10Runner, i18n } from "@stationeers-ic/ic10";
import type { Ic10Runner, Ic10Error } from "@stationeers-ic/ic10";

export interface DebugState {
  builder: Builer;
  runner: Ic10Runner;
  sourceLines: string[];
  execToSource: number[];
  sourceToExec: number[];
  breakpoints: Set<number>;
  finished: boolean;
  seenErrorIds: Set<number>;
  pendingErrors: string[];
}

export class IC10DebugSession {
  private state: DebugState | null = null;
  private i18nReady = false;

  async start(program: string, envPath?: string): Promise<{ errors: string[] }> {
    console.error("[SESSION] start called, envPath:", envPath);

    if (!this.i18nReady) {
      try {
        await i18n.init({ lng: "en", fallbackLng: "en", debug: false, resources: Languages });
        this.i18nReady = true;
      } catch (e) {
        console.error("[SESSION] i18n init failed:", e);
      }
    }

    const validationErrors = await ValidateIc10Runner.validate(program);
    const criticalErrors = validationErrors.filter(
      (e) => e.severity === ErrorSeverity.Critical || e.severity === ErrorSeverity.Strong,
    );
    if (criticalErrors.length > 0) {
      return { errors: criticalErrors.map((e) => e.message) };
    }

    let envJson: string;
    if (envPath && fs.existsSync(envPath)) {
      envJson = fs.readFileSync(envPath, "utf-8");
    } else {
      envJson = this.generateDefaultEnv(program);
    }

    // Parse environment
    const builder = Builer.from(envJson);

    // Inject the debugged code into the first chip
    // This overrides whatever code was in the env file
    for (const [, chip] of builder.Chips.entries()) {
      chip.setIc10Code(program);
      break;
    }

    const initOk = await builder.init();
    if (!initOk) {
      return { errors: ["Environment initialization failed"] };
    }

    // Get the first runner
    let runner: Ic10Runner | null = null;
    for (const [, r] of builder.Runners.entries()) {
      runner = r;
      break;
    }
    if (!runner) {
      return { errors: ["No runners found in environment"] };
    }

    // Re-init runner with the debugged code to get correct line positions
    runner.switchContext("sandbox");
    runner.init();
    runner.switchContext("real");
    runner.init();

    const sourceLines = program.split("\n");

    // Build mappings after runner is re-initialized with correct code
    const execToSource: number[] = runner.lines.map((line) => line.position);
    const sourceToExec: number[] = new Array(sourceLines.length).fill(-1);
    for (let i = 0; i < execToSource.length; i++) {
      sourceToExec[execToSource[i]] = i;
    }

    console.error("[SESSION] source lines:", sourceLines.length, "exec lines:", runner.lines.length);
    console.error("[SESSION] execToSource:", execToSource);
    console.error("[SESSION] first exec line position:", runner.lines[0]?.position, "text:", runner.lines[0]?.text);

    const seenErrorIds = new Set<number>();
    const pendingErrors: string[] = [];

    // Listen to runner errors and collect unique ones
    const onError = (error: Ic10Error) => {
      if (!seenErrorIds.has(error.id)) {
        seenErrorIds.add(error.id);
        const msg = `[${error.severity}] ${error.code}: ${error.message} (line ${error.line ?? "?"})`;
        pendingErrors.push(msg);
        console.error("[SESSION] runner error:", msg);
      }
    };
    const onFatalError = (error: Ic10Error) => {
      if (!seenErrorIds.has(error.id)) {
        seenErrorIds.add(error.id);
        const msg = `[FATAL] ${error.code}: ${error.message} (line ${error.line ?? "?"})`;
        pendingErrors.push(msg);
        console.error("[SESSION] runner fatalError:", msg);
      }
    };
    runner.on("error", onError);
    runner.on("fatalError", onFatalError);

    this.state = {
      builder,
      runner,
      sourceLines,
      execToSource,
      sourceToExec,
      breakpoints: new Set(),
      finished: false,
      seenErrorIds,
      pendingErrors,
    };

    return { errors: [] };
  }

  private generateDefaultEnv(code: string): string {
    return JSON.stringify({
      version: 1,
      chips: [{ id: 1, code }],
      devices: [
        {
          id: 1,
          PrefabName: "StructureCircuitHousingCompact",
          chip: 1,
          ports: [{ port: "default", network: "base" }],
        },
      ],
      networks: [{ id: "base", type: "data" }],
    });
  }

  private getCurrentSourceLine1Based(): number {
    if (!this.state) return 1;
    // getNextLineIndex() returns the exec index of the NEXT line to execute
    const execIdx = this.state.runner.context.getNextLineIndex();
    // Map exec index -> source line index (0-based) -> VS Code line (1-based)
    const sourceIdx = this.state.execToSource[execIdx] ?? 0;
    return sourceIdx + 1;
  }

  private async executeOneStep(): Promise<boolean> {
    if (!this.state || this.state.finished) return false;

    try {
      const hasMore = await this.state.runner.step();
      if (!hasMore) {
        this.state.finished = true;
        return false;
      }
      return true;
    } catch (e: any) {
      console.error("[SESSION] runner.step error:", e.message);
      this.state.finished = true;
      return false;
    }
  }

  async step(): Promise<{ line: number } | null> {
    if (!this.state || this.state.finished) return null;

    const hasMore = await this.executeOneStep();
    if (!hasMore) return null;

    const line = this.getCurrentSourceLine1Based();
    console.error("[SESSION] step: line=", line);
    return { line };
  }

  async continue(): Promise<{ line: number; stopped: boolean } | null> {
    if (!this.state) return null;

    while (!this.state.finished) {
      const hasMore = await this.executeOneStep();
      if (!hasMore) {
        return { line: this.getCurrentSourceLine1Based(), stopped: false };
      }

      const currentLine = this.getCurrentSourceLine1Based();
      if (this.state.breakpoints.has(currentLine)) {
        console.error("[SESSION] continue: hit breakpoint at line", currentLine);
        return { line: currentLine, stopped: true };
      }
    }

    return { line: this.getCurrentSourceLine1Based(), stopped: false };
  }

  setBreakpoint(line: number): void {
    this.state?.breakpoints.add(line);
  }

  removeBreakpoint(line: number): void {
    this.state?.breakpoints.delete(line);
  }

  removeAllBreakpoints(): void {
    this.state?.breakpoints.clear();
  }

  getRegisters(): Record<string, number> {
    if (!this.state) return {};

    const regs: Record<string, number> = {};
    for (let i = 0; i < 18; i++) {
      regs[`r${i}`] = 0;
    }
    regs.sp = 0;
    regs.ra = 0;

    const chip = this.state.runner.realContext.housing?.chip;
    if (chip) {
      for (let i = 0; i < 18; i++) {
        regs[`r${i}`] = chip.registers.get(i) ?? 0;
      }
      regs.sp = chip.registers.get(chip.SP) ?? 0;
      regs.ra = chip.registers.get(chip.RA) ?? 0;
    }

    return regs;
  }

  getDevices(): Record<string, Record<string, any>> {
    if (!this.state) return {};

    const devices: Record<string, Record<string, any>> = {};
    const housing = this.state.runner.realContext.housing;

    if (housing?.connectedDevices) {
      let pinIndex = 0;
      for (const [, device] of housing.connectedDevices) {
        if (pinIndex >= 6) break;
        devices[`d${pinIndex}`] = this.serializeDevice(device);
        pinIndex++;
      }
    }

    return devices;
  }

  private serializeDevice(device: any): Record<string, any> {
    const props: Record<string, any> = {};
    if (device.props) {
      for (const prop of device.props) {
        if (prop.value !== undefined && prop.value !== null) {
          props[prop.logicName] = prop.value;
        }
      }
    }
    return props;
  }

  getAliases(): Record<string, string> {
    if (!this.state) return {};

    const aliases: Record<string, string> = {};

    const sandbox = this.state.runner.sanboxContext;
    const chip = sandbox?.housing?.chip;
    if (chip?.defines) {
      for (const [name, define] of chip.defines) {
        if (define.type === "alias") {
          aliases[name] = String(define.value);
        }
      }
    }

    if (Object.keys(aliases).length === 0) {
      const realChip = this.state.runner.realContext.housing?.chip;
      if (realChip?.defines) {
        for (const [name, define] of realChip.defines) {
          if (define.type === "alias") {
            aliases[name] = String(define.value);
          }
        }
      }
    }

    return aliases;
  }

  getCurrentLine(): number {
    return this.getCurrentSourceLine1Based();
  }

  isFinished(): boolean {
    return this.state?.finished ?? true;
  }

  stop(): void {
    this.state = null;
  }

  drainPendingErrors(): string[] {
    if (!this.state) return [];
    const errors = this.state.pendingErrors.splice(0);
    return errors;
  }
}
