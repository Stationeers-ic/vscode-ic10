import * as fs from "node:fs";
import { Builer, ErrorSeverity, Languages, ValidateIc10Runner, i18n } from "@stationeers-ic/ic10";
import type { Ic10Runner } from "@stationeers-ic/ic10";

export interface DebugState {
  builder: Builer;
  runner: Ic10Runner;
  sourceLines: string[];
  execToSource: number[];
  breakpoints: Set<number>;
  finished: boolean;
  currentExecLine: number;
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

    // Validate code
    const validationErrors = await ValidateIc10Runner.validate(program);
    const criticalErrors = validationErrors.filter(
      (e) => e.severity === ErrorSeverity.Critical || e.severity === ErrorSeverity.Strong,
    );
    if (criticalErrors.length > 0) {
      return { errors: criticalErrors.map((e) => e.message) };
    }

    // Load environment
    let envJson: string;
    if (envPath && fs.existsSync(envPath)) {
      envJson = fs.readFileSync(envPath, "utf-8");
      console.error("[SESSION] loaded env from:", envPath);
    } else {
      envJson = this.generateDefaultEnv(program);
      console.error("[SESSION] generated default env");
    }

    // Parse and initialize
    const builder = Builer.from(envJson);
    console.error("[SESSION] Builer.from done, Runners:", builder.Runners.size);

    const initOk = await builder.init();
    console.error("[SESSION] builder.init:", initOk);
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

    // Build execution-to-source line mapping
    // runner.lines contains only non-empty, non-comment lines after lexer
    // Each Line has a .position property = source line number (0-indexed)
    const execToSource: number[] = runner.lines.map((line) => line.position);
    const sourceLines = program.split("\n");

    console.error("[SESSION] runner lines:", runner.lines.length, "source lines:", sourceLines.length);
    console.error("[SESSION] execToSource mapping:", execToSource);

    this.state = {
      builder,
      runner,
      sourceLines,
      execToSource,
      breakpoints: new Set(),
      finished: false,
      currentExecLine: 0,
    };

    return { errors: [] };
  }

  private generateDefaultEnv(code: string): string {
    return JSON.stringify({
      version: 1,
      chips: [{ id: 1, code }],
      devices: [{ id: 1, PrefabName: "StructureCircuitHousingCompact", chip: 1, ports: [] }],
      networks: [],
    });
  }

  private async executeOneStep(): Promise<boolean> {
    if (!this.state || this.state.finished) return false;

    // Capture the line that will be executed (before step advances the pointer)
    const execLineIndex = this.state.runner.context.getNextLineIndex();
    this.state.currentExecLine = execLineIndex;

    // Execute one IC10 instruction
    const hasMore = await this.state.runner.step();

    if (!hasMore) {
      this.state.finished = true;
      return false;
    }

    return true;
  }

  async step(): Promise<{ line: number } | null> {
    if (!this.state || this.state.finished) return null;

    const hasMore = await this.executeOneStep();
    if (!hasMore) return null;

    const sourceLine = this.execToSourceLine(this.state.currentExecLine);
    console.error("[SESSION] step: execLine=", this.state.currentExecLine, "sourceLine=", sourceLine);
    return { line: sourceLine };
  }

  async continue(): Promise<{ line: number; stopped: boolean } | null> {
    if (!this.state) return null;

    while (!this.state.finished) {
      const hasMore = await this.executeOneStep();
      if (!hasMore) {
        return { line: this.execToSourceLine(this.state.currentExecLine), stopped: false };
      }

      // Check breakpoints — map source line to check against user's breakpoints
      const sourceLine = this.execToSourceLine(this.state.currentExecLine);
      if (this.state.breakpoints.has(sourceLine)) {
        console.error("[SESSION] continue: hit breakpoint at source line", sourceLine);
        return { line: sourceLine, stopped: true };
      }
    }

    return { line: this.execToSourceLine(this.state.currentExecLine), stopped: false };
  }

  private execToSourceLine(execIndex: number): number {
    if (!this.state) return 0;
    // execToSource maps execution index -> source line (0-indexed)
    // VS Code uses 1-indexed lines, so add 1
    const sourceIdx = this.state.execToSource[execIndex] ?? 0;
    return sourceIdx + 1;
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

    // Read aliases from the sandbox context (where they are defined)
    const sandbox = this.state.runner.sanboxContext;
    const chip = sandbox?.housing?.chip;
    if (chip?.defines) {
      for (const [name, define] of chip.defines) {
        if (define.type === "alias") {
          aliases[name] = String(define.value);
        }
      }
    }

    // Also check real context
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
    if (!this.state) return 0;
    return this.execToSourceLine(this.state.currentExecLine);
  }

  isFinished(): boolean {
    return this.state?.finished ?? true;
  }

  stop(): void {
    this.state = null;
  }
}
