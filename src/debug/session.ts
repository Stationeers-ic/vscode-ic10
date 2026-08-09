import * as fs from "node:fs";
import { Builer, ErrorSeverity, Languages, ValidateIc10Runner, i18n } from "@stationeers-ic/ic10";

export interface DebugState {
  builder: Builer;
  currentLine: number;
  lines: string[];
  breakpoints: Set<number>;
  finished: boolean;
  code: string;
}

export class IC10DebugSession {
  private state: DebugState | null = null;
  private i18nReady = false;

  async start(program: string, envPath?: string): Promise<{ errors: string[] }> {
    const errors: string[] = [];
    console.error("[SESSION] start called, envPath:", envPath);

    // Initialize i18n
    if (!this.i18nReady) {
      try {
        await i18n.init({
          lng: "en",
          fallbackLng: "en",
          debug: false,
          resources: Languages,
        });
        this.i18nReady = true;
        console.error("[SESSION] i18n initialized");
      } catch (e) {
        console.error("[SESSION] i18n init failed:", e);
      }
    }

    // Validate code first
    console.error("[SESSION] validating code...");
    const validationErrors = await ValidateIc10Runner.validate(program);
    const criticalErrors = validationErrors.filter(
      (e) => e.severity === ErrorSeverity.Critical || e.severity === ErrorSeverity.Strong,
    );
    console.error("[SESSION] validation errors:", validationErrors.length, "critical:", criticalErrors.length);
    if (criticalErrors.length > 0) {
      return { errors: criticalErrors.map((e) => e.message) };
    }

    // Load or generate environment
    let envJson: string;
    if (envPath && fs.existsSync(envPath)) {
      envJson = fs.readFileSync(envPath, "utf-8");
      console.error("[SESSION] loaded env from file:", envPath);
    } else {
      envJson = this.generateDefaultEnv(program);
      console.error("[SESSION] generated default env");
    }

    // Parse environment
    console.error("[SESSION] parsing environment with Builer.from...");
    const builder = Builer.from(envJson);
    console.error("[SESSION] Builer.from done, Runners:", builder.Runners.size, "Devices:", builder.Devices.size);

    // Initialize builder (sandbox run)
    console.error("[SESSION] calling builder.init()...");
    const initOk = await builder.init();
    console.error("[SESSION] builder.init returned:", initOk);
    if (!initOk) {
      return { errors: ["Environment initialization failed — critical errors in sandbox"] };
    }

    const lines = program.split("\n");
    console.error("[SESSION] code lines:", lines.length);

    this.state = {
      builder,
      currentLine: 0,
      lines,
      breakpoints: new Set(),
      finished: false,
      code: program,
    };

    console.error("[SESSION] state initialized, ready to debug");
    return { errors: [] };
  }

  private generateDefaultEnv(code: string): string {
    const env = {
      version: 1,
      chips: [
        {
          id: 1,
          code,
        },
      ],
      devices: [
        {
          id: 1,
          PrefabName: "StructureCircuitHousingCompact",
          chip: 1,
          ports: [],
        },
      ],
      networks: [],
    };
    return JSON.stringify(env);
  }

  step(): { line: number } | null {
    if (!this.state || this.state.finished) return null;

    this.state.currentLine++;
    while (
      this.state.currentLine < this.state.lines.length &&
      this.isBlankOrComment(this.state.lines[this.state.currentLine])
    ) {
      this.state.currentLine++;
    }

    if (this.state.currentLine >= this.state.lines.length) {
      this.state.finished = true;
    }

    return { line: this.state.currentLine };
  }

  continue(): { line: number; stopped: boolean } | null {
    if (!this.state) return null;

    while (!this.state.finished) {
      this.state.currentLine++;
      while (
        this.state.currentLine < this.state.lines.length &&
        this.isBlankOrComment(this.state.lines[this.state.currentLine])
      ) {
        this.state.currentLine++;
      }

      if (this.state.currentLine >= this.state.lines.length) {
        this.state.finished = true;
        return { line: this.state.currentLine, stopped: false };
      }

      if (this.state.breakpoints.has(this.state.currentLine)) {
        return { line: this.state.currentLine, stopped: true };
      }
    }

    return { line: this.state.currentLine, stopped: false };
  }

  private isBlankOrComment(line: string): boolean {
    const trimmed = line.trim();
    return trimmed === "" || trimmed.startsWith("#");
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

    for (const [, runner] of this.state.builder.Runners.entries()) {
      const chip = runner.realContext.housing?.chip;
      if (chip) {
        for (let i = 0; i < 18; i++) {
          regs[`r${i}`] = chip.registers.get(i) ?? 0;
        }
        regs.sp = chip.registers.get(chip.SP) ?? 0;
        regs.ra = chip.registers.get(chip.RA) ?? 0;
        break;
      }
    }

    return regs;
  }

  getDevices(): Record<string, Record<string, any>> {
    if (!this.state) return {};

    const devices: Record<string, Record<string, any>> = {};

    const firstHousing = this.getFirstHousing();
    if (firstHousing) {
      let pinIndex = 0;
      for (const [pinNum, device] of firstHousing.connectedDevices) {
        if (pinIndex >= 6) break;
        const name = `d${pinIndex}`;
        devices[name] = this.serializeDevice(device);
        pinIndex++;
      }
    }

    return devices;
  }

  private getFirstHousing(): any {
    if (!this.state) return null;
    for (const [, device] of this.state.builder.Devices.entries()) {
      if (device.constructor.name === "Housing" || device.constructor.name?.includes("Housing")) {
        return device;
      }
    }
    return null;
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

    for (const [, runner] of this.state.builder.Runners.entries()) {
      const chip = runner.realContext.housing?.chip;
      if (chip?.defines) {
        for (const [name, define] of chip.defines) {
          if (define.type === "alias") {
            aliases[name] = String(define.value);
          }
        }
        break;
      }
    }

    return aliases;
  }

  getCurrentLine(): number {
    return this.state?.currentLine ?? 0;
  }

  isFinished(): boolean {
    return this.state?.finished ?? true;
  }

  stop(): void {
    this.state = null;
  }
}
