// IC10 Debug Session - manages debug state and execution
import * as fs from "node:fs";
import * as path from "node:path";
import { Builer, ErrorSeverity, Languages, ValidateIc10Runner, i18n } from "@stationeers-ic/ic10";
import type { EnvSchema, Ic10Error, Ic10Runner } from "@stationeers-ic/ic10";

export class IC10DebugSession {
  private builder: Builer | null = null;
  private runners: Ic10Runner[] = [];
  private sourceLines: string[] = [];
  private execToSource: number[] = [];
  private sourceToExec: number[] = [];
  private breakpoints = new Set<number>();
  private finished = false;
  private seenErrorIds = new Set<number>();
  private lastEnv: EnvSchema | null = null;

  // Start debug session
  async start(programPath: string, envPath: string): Promise<{ errors: string[]; env: EnvSchema | null }> {
    // Initialize i18n
    await this.ensureI18nReady();

    // Load environment JSON
    const envRaw = fs.readFileSync(envPath, "utf-8");
    const envData = JSON.parse(envRaw);

    // Read code from file specified in chips[0].file
    const chipConfig = envData.chips?.[0];
    if (!chipConfig?.file) {
      return { errors: ["No chip file specified in environment"], env: null };
    }

    // Resolve chip file path relative to env file
    const chipFilePath = path.resolve(path.dirname(envPath), chipConfig.file);
    if (!fs.existsSync(chipFilePath)) {
      return { errors: [`Chip file not found: ${chipFilePath}`], env: null };
    }

    const code = fs.readFileSync(chipFilePath, "utf-8");
    this.sourceLines = code.split("\n");

    // Validate code
    const validationErrors = await ValidateIc10Runner.validate(code);
    const criticalErrors = validationErrors.filter(
      (e) => e.severity === ErrorSeverity.Critical || e.severity === ErrorSeverity.Strong,
    );
    if (criticalErrors.length > 0) {
      return { errors: criticalErrors.map((e) => e.message), env: null };
    }

    // Remove "file" field and inject "code" field for builder
    chipConfig.file = undefined;
    chipConfig.code = code;

    // Create builder and initialize
    this.builder = Builer.from(JSON.stringify(envData));

    const initOk = await this.builder.init();
    if (!initOk) {
      return { errors: ["Environment initialization failed"], env: null };
    }

    // Collect all runners (already initialized by builder.init())
    this.runners = Array.from(this.builder.Runners.values());

    // Ensure runners are in real context for debugging
    for (const runner of this.runners) {
      runner.switchContext("real");
    }

    // Build line mappings
    const mainRunner = this.runners[0];
    if (mainRunner) {
      this.execToSource = mainRunner.lines.map((line) => line.position);
      this.sourceToExec = new Array(this.sourceLines.length).fill(-1);
      for (let i = 0; i < this.execToSource.length; i++) {
        this.sourceToExec[this.execToSource[i]] = i;
      }
    }

    // Get initial environment
    this.lastEnv = this.builder.toData(true);

    return { errors: [], env: this.lastEnv };
  }

  // Execute one step
  async step(): Promise<{ line: number; env: EnvSchema; errors: string[] } | null> {
    if (this.finished || this.runners.length === 0) return null;

    const runner = this.runners[0];
    try {
      const hasMore = await runner.step();
      if (!hasMore) {
        this.finished = true;
        return null;
      }

      // Collect errors from all runners
      const errors = this.collectAllErrors();

      // Update environment
      this.lastEnv = this.builder?.toData(true) ?? null;

      // Get current line
      const line = this.getCurrentLine();

      return { line, env: this.lastEnv ?? ({} as EnvSchema), errors };
    } catch (e: any) {
      console.error("[SESSION] step error:", e.message);
      this.finished = true;
      return null;
    }
  }

  // Continue until breakpoint or end
  async continue(): Promise<{ line: number; stopped: boolean; env: EnvSchema; errors: string[] } | null> {
    if (this.finished || this.runners.length === 0) return null;

    while (!this.finished) {
      const result = await this.step();
      if (!result) break;

      // Check breakpoints
      if (this.breakpoints.has(result.line)) {
        return { line: result.line, stopped: true, env: result.env, errors: result.errors };
      }
    }

    const env = this.lastEnv ?? ({} as EnvSchema);
    return { line: this.getCurrentLine(), stopped: false, env, errors: [] };
  }

  // Collect errors from all runners with deduplication
  private collectAllErrors(): string[] {
    const errors: string[] = [];

    for (const runner of this.runners) {
      // Collect errors from network
      runner.context.collectErrors();

      // Get errors from context
      for (const error of runner.context.errors) {
        if (!this.seenErrorIds.has(error.id)) {
          this.seenErrorIds.add(error.id);
          const msg = `[${error.severity}] ${error.code}: ${error.message} (line ${error.line ?? "?"})`;
          errors.push(msg);
          console.error("[SESSION]", msg);
        }
      }
    }

    return errors;
  }

  // Get current line number (1-based)
  getCurrentLine(): number {
    if (this.runners.length === 0) return 1;
    const runner = this.runners[0];
    const execIdx = runner.context.getNextLineIndex();
    const sourceIdx = this.execToSource[execIdx] ?? 0;
    return sourceIdx + 1;
  }

  // Get register values
  getRegisters(): Record<string, number> {
    if (this.runners.length === 0) return {};

    const regs: Record<string, number> = {};
    for (let i = 0; i < 18; i++) {
      regs[`r${i}`] = 0;
    }
    regs.sp = 0;
    regs.ra = 0;

    const chip = this.runners[0].realContext.housing?.chip;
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
    if (this.runners.length === 0) return {};

    const devices: Record<string, Record<string, any>> = {};
    const housing = this.runners[0].realContext.housing;

    // Add housing as "db"
    if (housing) {
      devices.db = this.serializeDevice(housing);
    }

    // Add connected devices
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

  // Serialize device properties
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

  // Get alias definitions
  getAliases(): Record<string, string> {
    if (this.runners.length === 0) return {};

    const aliases: Record<string, string> = {};
    const chip = this.runners[0].realContext.housing?.chip;
    if (chip?.defines) {
      for (const [name, define] of chip.defines) {
        if (define.type === "alias") {
          aliases[name] = String(define.value);
        }
      }
    }
    return aliases;
  }

  // Get last environment
  getLastEnv(): EnvSchema | null {
    return this.lastEnv;
  }

  // Breakpoint management
  setBreakpoint(line: number): void {
    this.breakpoints.add(line);
  }

  removeBreakpoint(line: number): void {
    this.breakpoints.delete(line);
  }

  removeAllBreakpoints(): void {
    this.breakpoints.clear();
  }

  isFinished(): boolean {
    return this.finished;
  }

  stop(): void {
    this.finished = true;
    this.builder = null;
    this.runners = [];
  }

  private async ensureI18nReady(): Promise<void> {
    try {
      await i18n.init({ lng: "en", fallbackLng: "en", debug: false, resources: Languages });
    } catch (e) {
      console.error("[SESSION] i18n init failed:", e);
    }
  }
}
