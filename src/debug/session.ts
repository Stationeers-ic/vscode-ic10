// IC10 Debug Session - manages debug state and execution
import * as fs from "node:fs";
import { Builer, ErrorSeverity, Languages, ValidateIc10Runner, i18n } from "@stationeers-ic/ic10";
import type { Ic10Error, Ic10Runner } from "@stationeers-ic/ic10";

// Debug state interface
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
  aliases: Record<string, string>;
}

export class IC10DebugSession {
  private state: DebugState | null = null;
  private i18nReady = false;

  // Initialize debug session with program code and optional environment file
  async start(program: string, envPath?: string): Promise<{ errors: string[] }> {
    console.error("[SESSION] start called, envPath:", envPath);

    // Initialize i18n if not done yet
    await this.ensureI18nReady();

    // Validate code and check for critical errors
    const validationErrors = await ValidateIc10Runner.validate(program);
    const criticalErrors = validationErrors.filter(
      (e) => e.severity === ErrorSeverity.Critical || e.severity === ErrorSeverity.Strong,
    );
    if (criticalErrors.length > 0) {
      return { errors: criticalErrors.map((e) => e.message) };
    }

    // Load or generate environment
    const envJson = this.loadEnvironment(program, envPath);

    // Create builder and initialize
    const builder = Builer.from(envJson);
    this.injectCodeIntoBuilder(builder, program);

    const initOk = await builder.init();
    if (!initOk) {
      return { errors: ["Environment initialization failed"] };
    }

    // Get runner and re-initialize with debugged code
    const runner = this.getRunnerFromBuilder(builder);
    if (!runner) {
      return { errors: ["No runners found in environment"] };
    }

    this.reinitializeRunner(runner);

    // Build line mappings and state
    const sourceLines = program.split("\n");
    const { execToSource, sourceToExec } = this.buildLineMappings(runner, sourceLines);

    console.error("[SESSION] source lines:", sourceLines.length, "exec lines:", runner.lines.length);
    console.error("[SESSION] execToSource:", execToSource);

    // Set up error tracking
    const seenErrorIds = new Set<number>();
    const pendingErrors: string[] = [];
    this.setupErrorHandlers(runner, seenErrorIds, pendingErrors);

    // Initialize aliases from sandbox context
    const aliases = this.extractAliases(runner.sanboxContext);

    // Store debug state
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
      aliases,
    };

    return { errors: [] };
  }

  // Initialize i18n if not already done
  private async ensureI18nReady(): Promise<void> {
    if (!this.i18nReady) {
      try {
        await i18n.init({ lng: "en", fallbackLng: "en", debug: false, resources: Languages });
        this.i18nReady = true;
      } catch (e) {
        console.error("[SESSION] i18n init failed:", e);
      }
    }
  }

  // Load environment from file or generate default
  private loadEnvironment(program: string, envPath?: string): string {
    if (envPath && fs.existsSync(envPath)) {
      return fs.readFileSync(envPath, "utf-8");
    }
    return this.generateDefaultEnv(program);
  }

  // Generate default environment JSON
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

  // Inject debugged code into the first chip in builder
  private injectCodeIntoBuilder(builder: Builer, code: string): void {
    for (const [, chip] of builder.Chips.entries()) {
      chip.setIc10Code(code);
      break;
    }
  }

  // Get first runner from builder
  private getRunnerFromBuilder(builder: Builer): Ic10Runner | null {
    for (const [, r] of builder.Runners.entries()) {
      return r;
    }
    return null;
  }

  // Re-initialize runner with debugged code for correct line positions
  private reinitializeRunner(runner: Ic10Runner): void {
    runner.switchContext("sandbox");
    runner.init();
    runner.switchContext("real");
    runner.init();
  }

  // Build mappings between execution lines and source lines
  private buildLineMappings(
    runner: Ic10Runner,
    sourceLines: string[],
  ): {
    execToSource: number[];
    sourceToExec: number[];
  } {
    const execToSource: number[] = runner.lines.map((line) => line.position);
    const sourceToExec: number[] = new Array(sourceLines.length).fill(-1);

    for (let i = 0; i < execToSource.length; i++) {
      sourceToExec[execToSource[i]] = i;
    }

    console.error("[SESSION] execToSource:", execToSource);
    console.error("[SESSION] first exec line position:", runner.lines[0]?.position, "text:", runner.lines[0]?.text);

    return { execToSource, sourceToExec };
  }

  // Set up error handlers for runner
  private setupErrorHandlers(runner: Ic10Runner, seenErrorIds: Set<number>, pendingErrors: string[]): void {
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
  }

  // Get current source line number (1-based for VS Code)
  private getCurrentSourceLine1Based(): number {
    if (!this.state) return 1;
    // getNextLineIndex() returns the exec index of the NEXT line to execute
    const execIdx = this.state.runner.context.getNextLineIndex();
    // Map exec index -> source line index (0-based) -> VS Code line (1-based)
    const sourceIdx = this.state.execToSource[execIdx] ?? 0;
    return sourceIdx + 1;
  }

  // Execute one instruction step
  private async executeOneStep(): Promise<boolean> {
    if (!this.state || this.state.finished) return false;

    try {
      const hasMore = await this.state.runner.step();
      if (!hasMore) {
        this.state.finished = true;
        return false;
      }

      // Collect errors from network after each step
      this.state.runner.context.collectErrors();

      // Update aliases from real context after each step
      const realAliases = this.extractAliases(this.state.runner.realContext);
      Object.assign(this.state.aliases, realAliases);

      // Refresh environment state from builder
      this.state.builder.toData(true);

      return true;
    } catch (e: any) {
      console.error("[SESSION] runner.step error:", e.message);
      this.state.finished = true;
      return false;
    }
  }

  // Step over - execute one instruction and return new position
  async step(): Promise<{ line: number } | null> {
    if (!this.state || this.state.finished) return null;

    const hasMore = await this.executeOneStep();
    if (!hasMore) return null;

    const line = this.getCurrentSourceLine1Based();
    console.error("[SESSION] step: line=", line);
    return { line };
  }

  // Extract aliases from a context
  private extractAliases(context: any): Record<string, string> {
    const aliases: Record<string, string> = {};
    const chip = context?.housing?.chip;
    if (chip?.defines) {
      for (const [name, define] of chip.defines) {
        if (define.type === "alias") {
          aliases[name] = String(define.value);
        }
      }
    }
    return aliases;
  }

  // Continue execution until breakpoint or end
  async continue(): Promise<{ line: number; stopped: boolean } | null> {
    if (!this.state) return null;

    while (!this.state.finished) {
      const hasMore = await this.executeOneStep();
      if (!hasMore) {
        return { line: this.getCurrentSourceLine1Based(), stopped: false };
      }

      // Check for breakpoints
      const currentLine = this.getCurrentSourceLine1Based();
      if (this.state.breakpoints.has(currentLine)) {
        console.error("[SESSION] continue: hit breakpoint at line", currentLine);
        return { line: currentLine, stopped: true };
      }
    }

    return { line: this.getCurrentSourceLine1Based(), stopped: false };
  }

  // Breakpoint management
  setBreakpoint(line: number): void {
    this.state?.breakpoints.add(line);
  }

  removeBreakpoint(line: number): void {
    this.state?.breakpoints.delete(line);
  }

  removeAllBreakpoints(): void {
    this.state?.breakpoints.clear();
  }

  // Get register values
  getRegisters(): Record<string, number> {
    if (!this.state) return {};

    // Initialize all registers to 0
    const regs: Record<string, number> = {};
    for (let i = 0; i < 18; i++) {
      regs[`r${i}`] = 0;
    }
    regs.sp = 0;
    regs.ra = 0;

    // Read actual values from chip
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

  // Get device properties
  getDevices(): Record<string, Record<string, any>> {
    if (!this.state) return {};

    const devices: Record<string, Record<string, any>> = {};
    const housing = this.state.runner.realContext.housing;

    // Add housing itself as "db" (device board)
    if (housing) {
      devices["db"] = this.serializeDevice(housing);
    }

    // Add connected devices (d0-d5)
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

  // Serialize device properties to key-value object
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

  // Get alias definitions (cached, updated after each step)
  getAliases(): Record<string, string> {
    if (!this.state) return {};
    return { ...this.state.aliases };
  }

  // Get current line number
  getCurrentLine(): number {
    return this.getCurrentSourceLine1Based();
  }

  // Check if execution is finished
  isFinished(): boolean {
    return this.state?.finished ?? true;
  }

  // Stop debug session
  stop(): void {
    this.state = null;
  }

  // Drain and return all pending errors
  drainPendingErrors(): string[] {
    if (!this.state) return [];
    return this.state.pendingErrors.splice(0);
  }
}
