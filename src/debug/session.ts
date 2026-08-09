export interface DebugState {
  code: string;
  lines: string[];
  currentLine: number;
  registers: Map<number, number>;
  breakpoints: Set<number>;
  finished: boolean;
}

export class IC10DebugSession {
  private state: DebugState | null = null;

  async start(program: string): Promise<void> {
    const lines = program.split("\n").filter((l) => l.trim() && !l.trim().startsWith("#"));

    this.state = {
      code: program,
      lines,
      currentLine: 0,
      registers: new Map(),
      breakpoints: new Set(),
      finished: false,
    };
  }

  step(): { line: number; registers: Record<string, number> } | null {
    if (!this.state || this.state.finished) return null;

    this.state.currentLine++;

    if (this.state.currentLine >= this.state.lines.length) {
      this.state.finished = true;
    }

    return {
      line: this.state.currentLine,
      registers: this.getRegisters(),
    };
  }

  continue(): { line: number; stopped: boolean } | null {
    if (!this.state) return null;

    while (!this.state.finished) {
      this.state.currentLine++;

      if (this.state.breakpoints.has(this.state.currentLine)) {
        return { line: this.state.currentLine, stopped: true };
      }

      if (this.state.currentLine >= this.state.lines.length) {
        this.state.finished = true;
      }
    }

    return { line: this.state.currentLine, stopped: false };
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
      regs[`r${i}`] = this.state.registers.get(i) ?? 0;
    }
    return regs;
  }

  getStack(): number[] {
    return [0, 0, 0, 0, 0];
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
