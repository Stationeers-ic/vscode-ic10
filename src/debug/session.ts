// IC10 Debug Session - manages debug state and execution
import * as fs from "node:fs";
import * as path from "node:path";

import type { Device, EnvSchema, Ic10Error, Ic10Runner } from "@stationeers-ic/ic10";
import { Builer, ErrorSeverity, ValidateIc10Runner } from "@stationeers-ic/ic10";
import type { IcxConsoleEvent, SourceMapEntry } from "@stationeers-ic/icx";

import { t } from "../i18n";
import type { IcxDebugVariable, IcxDebugVariableValue } from "../icx/output";
import { ensureI18nInitialized } from "../lsp/helpers";
import { DevicePluginHost, type DevicePluginHostOptions } from "./device-plugins";
import { evaluateIcxConsoleEvent, type IcxConsoleOutput } from "./icx-console";
import { getNetworksForChip } from "./network";

export interface IcxDebugSource {
  sourcePath: string;
  manifestPath: string;
  housing: string;
}

interface ChipSourceMap {
  sourcePath: string;
  entries: SourceMapEntry[];
  source: string;
  housing: string;
  variables: IcxDebugVariable[];
  consoleEvents: IcxConsoleEvent[];
  functionRanges: Array<{ start: number; end: number }>;
}

interface BreakpointRequest {
  line: number;
  condition?: string;
}

export interface SourceLocation {
  path: string;
  line: number;
  column: number;
}

export type IC10DebugSessionOptions = DevicePluginHostOptions;

export type SourceStepKind = "next" | "in" | "out";

export interface StepResult {
  line: number;
  env: EnvSchema;
  errors: string[];
  chipId?: number;
  yielded?: boolean;
  finished?: boolean;
  halted?: boolean;
}

export interface ContinueResult {
  line: number;
  stopped: boolean;
  reason: "breakpoint" | "pause" | "yield" | null;
  env: EnvSchema;
  errors: string[];
  chipId?: number;
}

export interface SourceStepResult {
  line: number;
  env: EnvSchema;
  errors: string[];
  chipId?: number;
  stoppedReason?: "breakpoint" | "pause" | "yield" | "step";
  finished?: boolean;
  halted?: boolean;
}

type SleepContext = { sleepHandler?: (seconds: number) => Promise<void> };
type RunnerStopState = { executionStopped?: boolean };

function findFunctionRanges(source: string): Array<{ start: number; end: number }> {
  const ranges: Array<{ start: number; end: number }> = [];
  const pattern = /\bfunc\s+[A-Za-z_]\w*\s*\([^)]*\)\s*\{/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(source))) {
    const braceStart = match.index + match[0].lastIndexOf("{");
    let depth = 0;
    for (let index = braceStart; index < source.length; index++) {
      const char = source[index];
      if (char === "{") depth++;
      else if (char === "}") {
        depth--;
        if (depth === 0) {
          ranges.push({ start: match.index, end: index + 1 });
          pattern.lastIndex = index + 1;
          break;
        }
      }
    }
  }
  return ranges;
}

function formatSourceError(filePath: string, error: Ic10Error): string {
  const line = error.line === undefined ? "?" : error.line + 1;
  const column = error.start === undefined ? 1 : error.start + 1;
  const ic10Line = error.line === undefined ? "" : ` (IC10 line ${error.line})`;
  return `${path.basename(filePath)}:${line}:${column}${ic10Line} ${error.code}: ${error.message}`;
}

export class IC10DebugSession {
  private builder: Builer | null = null;
  private runners: Ic10Runner[] = [];
  private breakpoints = new Map<number, Map<number, string | undefined>>();
  private breakpointRequests = new Map<string, BreakpointRequest[]>();
  private chipSourceMaps = new Map<number, ChipSourceMap>();
  private finished = false;
  private seenErrorIds = new Set<number>();
  private consoleEndEmitted = new Set<number>();
  private consoleListener?: (output: IcxConsoleOutput) => void;
  private lastEnv: EnvSchema | null = null;
  private readonly pluginHost: DevicePluginHost;

  // Chip metadata tracking
  private lastBreakpointExec = new Map<number, number>();

  private chipFiles = new Map<number, string>(); // chipId → source file path
  private mainChipId: number = 0;
  private chipPrefabs = new Map<number, string>(); // chipId → PrefabName
  private chipConfigs: any[] = [];

  constructor(options: IC10DebugSessionOptions = {}) {
    this.pluginHost = new DevicePluginHost(options);
  }

  // Start debug session
  async start(
    programPath: string,
    envPath: string,
    workspaceChipFiles: string[] = [],
    icxSource?: IcxDebugSource,
    locale = "en",
  ): Promise<{ errors: string[]; env: EnvSchema | null }> {
    this.clearSleepHandlers();
    await this.pluginHost.dispose();
    this.finished = false;
    this.lastBreakpointExec.clear();
    this.seenErrorIds.clear();
    this.consoleEndEmitted.clear();
    this.chipSourceMaps.clear();
    this.chipFiles.clear();
    this.chipPrefabs.clear();
    this.breakpoints.clear();
    await this.ensureI18nReady(locale);

    // Check if env file exists
    if (!fs.existsSync(envPath)) {
      const programName = path.basename(programPath);
      return {
        errors: [
          t("environmentNotFound", { program: programName }),
          t("environmentExpected", { file: path.basename(envPath) }),
          t("environmentCreate"),
        ],
        env: null,
      };
    }

    // Load environment JSON
    const envRaw = fs.readFileSync(envPath, "utf-8");
    const envData = JSON.parse(envRaw);
    delete envData.meta; // Strip editor metadata (not needed for debugging)
    const envDir = path.dirname(envPath);
    const mainProgramPath = path.resolve(programPath);

    // Store chip configs
    this.chipConfigs = envData.chips ?? [];

    // Find main chip by matching open file path
    this.mainChipId = this.findMainChip(this.chipConfigs, programPath, envDir);

    // Read code from ALL chips, validate main chip
    for (const chipConfig of this.chipConfigs) {
      const housing = envData.devices?.find((device: any) => device.chip === chipConfig.id);
      if (chipConfig.file) {
        let chipFilePath =
          chipConfig.id === this.mainChipId && fs.existsSync(mainProgramPath)
            ? mainProgramPath
            : path.resolve(envDir, chipConfig.file);
        if (!fs.existsSync(chipFilePath) && !path.isAbsolute(chipConfig.file)) {
          const matches = this.findWorkspaceChipFile(chipConfig.file, workspaceChipFiles);
          if (matches.length > 1) {
            return {
              errors: [
                t("ambiguousChip", { file: chipConfig.file, id: chipConfig.id }),
                t("ambiguousMatches", { matches: matches.map((file) => path.relative(envDir, file)).join(", ") }),
                t("selectExactChip"),
              ],
              env: null,
            };
          }
          if (matches.length === 1) chipFilePath = matches[0];
        }
        if (fs.existsSync(chipFilePath)) {
          const code = fs.readFileSync(chipFilePath, "utf-8");
          this.chipFiles.set(chipConfig.id, chipFilePath);
          if (icxSource) this.loadChipSourceMap(chipConfig.id, chipFilePath, icxSource);

          // Validate main chip code
          if (chipConfig.id === this.mainChipId) {
            const validationErrors = await ValidateIc10Runner.validate(code);
            const criticalErrors = validationErrors.filter(
              (e) => e.severity === ErrorSeverity.Critical || e.severity === ErrorSeverity.Strong,
            );
            if (criticalErrors.length > 0) {
              return { errors: criticalErrors.map((error) => formatSourceError(chipFilePath, error)), env: null };
            }
          }

          // Remove "file" field and inject "code" field for builder
          chipConfig.file = undefined;
          chipConfig.code = code;
        } else if (!housing && chipConfig.id !== this.mainChipId) {
          chipConfig.file = undefined;
          chipConfig.code = "";
        } else {
          return {
            errors: [
              t("chipNotFound", { id: chipConfig.id, file: chipFilePath }),
              t("checkChipPath", { file: path.basename(envPath) }),
            ],
            env: null,
          };
        }
      }

      // Track prefab name from devices that reference this chip
      if (housing?.PrefabName) {
        this.chipPrefabs.set(chipConfig.id, housing.PrefabName);
      }
    }

    // Create builder and initialize
    this.builder = Builer.from(JSON.stringify(envData));

    const initOk = await this.builder.init();
    if (!initOk) {
      return { errors: [t("environmentInitFailed")], env: null };
    }

    // Collect all runners (already initialized by builder.init())
    this.runners = Array.from(this.builder.Runners.values());

    // Ensure runners are in real context for debugging with simulated, non-blocking sleep
    for (const runner of this.runners) {
      runner.switchContext("real");
      (runner.realContext as SleepContext).sleepHandler = async () => {
        await new Promise<void>((resolve) => setImmediate(resolve));
      };
    }

    if (this.chipConfigs.length === 0) {
      return { errors: [t("noChips", { file: path.basename(envPath) })], env: null };
    }

    const mainRunner = this.getRunnerForChip(this.mainChipId);
    if (!mainRunner) {
      return {
        errors: [t("chipNotAssigned", { id: this.mainChipId }), t("assignChip", { file: path.basename(envPath) })],
        env: null,
      };
    }

    this.applyBreakpoints();

    try {
      await this.pluginHost.load(this.builder.Devices.values(), envDir);
      await this.pluginHost.tick();
    } catch (error) {
      this.finished = true;
      await this.pluginHost.dispose().catch(() => {});
      return { errors: [error instanceof Error ? error.message : String(error)], env: null };
    }

    // Get initial environment
    this.lastEnv = this.builder.toData(true);

    return { errors: [], env: this.lastEnv };
  }

  private loadChipSourceMap(chipId: number, chipFilePath: string, debugSource: IcxDebugSource): void {
    const manifest = JSON.parse(fs.readFileSync(debugSource.manifestPath, "utf-8")) as {
      outputs: Array<{
        name: string;
        file: string;
        sourceMap: SourceMapEntry[];
        variables?: IcxDebugVariable[];
        consoleEvents?: IcxConsoleEvent[];
      }>;
    };
    const output =
      manifest.outputs.find(
        (candidate) =>
          path.normalize(path.resolve(path.dirname(chipFilePath), candidate.file)) === path.normalize(chipFilePath),
      ) ?? manifest.outputs.find((candidate) => candidate.name === debugSource.housing && chipId === this.mainChipId);
    if (!output) return;
    const source = fs.readFileSync(debugSource.sourcePath, "utf-8");
    this.chipSourceMaps.set(chipId, {
      sourcePath: debugSource.sourcePath,
      entries: output.sourceMap,
      source,
      housing: output.name,
      variables: output.variables ?? [],
      consoleEvents: output.consoleEvents ?? [],
      functionRanges: findFunctionRanges(source),
    });
  }

  private findWorkspaceChipFile(fileName: string, workspaceChipFiles: string[]): string[] {
    const requested = path.normalize(fileName).replace(/^\.[\\/]/, "");
    const suffix = `${path.sep}${requested}`;
    return Array.from(
      new Set(
        workspaceChipFiles
          .filter((file) => fs.existsSync(file))
          .map((file) => path.normalize(file))
          .filter((file) => file === requested || file.endsWith(suffix)),
      ),
    );
  }

  // Find main chip by matching open file path
  private findMainChip(chips: any[], programPath: string, envDir: string): number {
    const normalizedProgram = path.normalize(programPath);
    for (const chip of chips) {
      if (chip.file) {
        const chipFilePath = path.resolve(envDir, chip.file);
        if (path.normalize(chipFilePath) === normalizedProgram) {
          return chip.id;
        }
      }
    }
    console.warn("[SESSION] No chip matched open file, using chips[0]");
    return chips[0]?.id ?? 0;
  }

  // Get runner for specific chip
  private getRunnerForChip(chipId: number): Ic10Runner | undefined {
    return this.runners.find((r) => r.realContext.housing?.chip?.id === chipId);
  }

  onConsoleOutput(listener: ((output: IcxConsoleOutput) => void) | undefined): void {
    this.consoleListener = listener;
  }

  // Get all chip IDs
  getChipIds(): number[] {
    return this.runners.map((r) => r.realContext.housing?.chip?.id ?? 0).filter((id) => id > 0);
  }

  // Get main chip ID
  getMainChipId(): number {
    return this.mainChipId;
  }

  // Get chip prefab name
  getChipPrefab(chipId: number): string {
    return this.chipPrefabs.get(chipId) ?? `Chip ${chipId}`;
  }

  // Get chip file path
  getChipFile(chipId: number): string {
    return this.chipFiles.get(chipId) ?? "";
  }

  // Execute one step across ALL chips
  async step(serializeEnv = true): Promise<StepResult | null> {
    if (this.finished || this.runners.length === 0) return null;

    try {
      let anyHasMore = false;
      let yielded = false;
      let haltedOnError = false;
      for (const runner of this.runners) {
        this.emitConsoleEvents(runner.realContext.housing?.chip?.id ?? 0);
        const execIdxBefore = runner.context.getNextLineIndex();
        const lineBefore = runner.lines[execIdxBefore] as { instructionName?: string } | undefined;
        const wasStopped = (runner as unknown as RunnerStopState).executionStopped === true;
        const hasMore = await runner.step();
        const executedInstruction = !wasStopped && execIdxBefore < runner.lines.length;
        if (executedInstruction && lineBefore?.instructionName?.toLowerCase() === "yield") {
          yielded = true;
        }
        if (runner.context.criticalError !== false || ((wasStopped || !hasMore) && runner.context.errors.length > 0)) {
          haltedOnError = true;
        }
        if (hasMore) anyHasMore = true;
      }

      await this.pluginHost.tick();

      const errors = this.collectAllErrors();
      const env =
        serializeEnv || !anyHasMore || haltedOnError ? this.snapshotEnv() : (this.lastEnv ?? ({} as EnvSchema));
      const line = this.getCurrentLine();

      if (!anyHasMore) {
        if (haltedOnError || errors.length > 0) {
          return { line, env, errors, yielded, finished: false, halted: true };
        }
        // Finish plugin lifecycle and mark EOF without disposing runner/builder state used by Variables and stack views.
        this.finished = true;
        await this.pluginHost.dispose().catch(() => {});
        return null;
      }

      return { line, env, errors, yielded };
    } catch (e: any) {
      this.finished = true;
      this.clearSleepHandlers();
      await this.pluginHost.dispose().catch(() => {});
      console.error("[SESSION] step error:", e.message);
      throw e;
    }
  }

  private snapshotEnv(): EnvSchema {
    if (this.builder) {
      this.lastEnv = this.builder.toData(true);
    }
    return this.lastEnv ?? ({} as EnvSchema);
  }

  private getSpValue(chipId: number): number {
    const chip = this.getRunnerForChip(chipId)?.realContext.housing?.chip;
    return chip ? (chip.registers.get(chip.SP) ?? 0) : 0;
  }

  private emitConsoleEvents(chipId: number): void {
    if (!this.consoleListener) return;
    const sourceMap = this.chipSourceMaps.get(chipId);
    const runner = this.getRunnerForChip(chipId);
    if (!sourceMap || !runner || sourceMap.consoleEvents.length === 0) return;
    const outputLine = runner.context.getNextLineIndex();
    if (outputLine >= runner.lines.length) {
      if (this.consoleEndEmitted.has(chipId)) return;
      this.consoleEndEmitted.add(chipId);
    }
    const events = sourceMap.consoleEvents
      .filter((event) => event.outputLine === outputLine)
      .sort((left, right) => left.span.start - right.span.start);
    for (const event of events) {
      const output = evaluateIcxConsoleEvent(event, sourceMap.sourcePath, sourceMap.source, {
        getIcxVariableValue: (expression) => this.getIcxVariableValue(expression, chipId, event.span.start),
        getRegisters: () => this.getRegisters(chipId),
        getDevices: () => this.getDevices(chipId),
        getAliases: () => this.getAliases(chipId),
        getDefines: () => this.getDefines(chipId),
      });
      this.consoleListener(output);
    }
  }

  async continue(shouldPause: () => boolean = () => false): Promise<ContinueResult | null> {
    if (this.finished || this.runners.length === 0) return null;

    let steps = 0;
    let lastYield = Date.now();
    let firstIteration = true;
    while (!this.finished) {
      if (shouldPause()) {
        this.lastBreakpointExec.clear();
        return {
          line: this.getCurrentLine(),
          stopped: true,
          reason: "pause",
          env: this.snapshotEnv(),
          errors: [],
        };
      }

      for (const runner of this.runners) {
        const chipId = runner.realContext.housing?.chip?.id ?? 0;
        const execIdx = runner.context.getNextLineIndex();
        const skipCurrentBreakpoint = firstIteration && this.lastBreakpointExec.get(chipId) === execIdx;
        if (skipCurrentBreakpoint) this.lastBreakpointExec.delete(chipId);
        if (!skipCurrentBreakpoint && this.matchBreakpoint(chipId, execIdx)) {
          this.lastBreakpointExec.set(chipId, execIdx);
          return {
            line: this.getCurrentLine(chipId),
            stopped: true,
            reason: "breakpoint",
            env: this.snapshotEnv(),
            errors: [],
            chipId,
          };
        }
      }

      const result = await this.step(false);
      firstIteration = false;
      if (!result) break;
      steps++;

      for (const runner of this.runners) {
        const chipId = runner.realContext.housing?.chip?.id ?? 0;
        const execIdx = runner.context.getNextLineIndex();
        if (this.matchBreakpoint(chipId, execIdx)) {
          this.lastBreakpointExec.set(chipId, execIdx);
          return {
            line: this.getCurrentLine(chipId),
            stopped: true,
            reason: "breakpoint",
            env: this.snapshotEnv(),
            errors: result.errors,
            chipId,
          };
        }
      }

      if (result.halted || result.errors.length > 0) {
        this.lastBreakpointExec.clear();
        return {
          line: this.getCurrentLine(),
          stopped: true,
          reason: "pause",
          env: this.snapshotEnv(),
          errors: result.errors,
        };
      }

      if (result.finished || this.finished) break;

      // Stop at the simulated game tick boundary so yield loops behave like one game tick per Continue.
      if (result.yielded) {
        this.lastBreakpointExec.clear();
        await new Promise<void>((resolve) => setImmediate(resolve));
        return {
          line: this.getCurrentLine(),
          stopped: true,
          reason: shouldPause() ? "pause" : "yield",
          env: this.snapshotEnv(),
          errors: result.errors,
        };
      }

      if (steps % 200 === 0 || Date.now() - lastYield >= 15) {
        await new Promise<void>((resolve) => setImmediate(resolve));
        lastYield = Date.now();
      }
    }

    return { line: this.getCurrentLine(), stopped: false, reason: null, env: this.snapshotEnv(), errors: [] };
  }

  async stepSourceLine(
    kind: SourceStepKind,
    shouldPause: () => boolean = () => false,
  ): Promise<SourceStepResult | null> {
    if (this.finished || this.runners.length === 0) return null;

    const chipId = this.mainChipId;
    const sourceMap = this.chipSourceMaps.get(chipId);
    this.lastBreakpointExec.clear();

    if (kind === "in" || !sourceMap) {
      if (kind !== "out") {
        const result = await this.step(true);
        if (!result) return null;
        return {
          line: result.line,
          env: result.env,
          errors: result.errors,
          finished: result.finished,
          halted: result.halted,
          stoppedReason: result.halted ? "pause" : "step",
        };
      }

      const startSp = this.getSpValue(chipId);
      const errors: string[] = [];
      for (let i = 0; i < 200; i++) {
        if (shouldPause()) {
          return { line: this.getCurrentLine(), env: this.snapshotEnv(), errors, stoppedReason: "pause", chipId };
        }
        const result = await this.step(false);
        if (!result) return null;
        errors.push(...result.errors);
        if (result.halted) {
          return {
            line: result.line,
            env: this.snapshotEnv(),
            errors,
            stoppedReason: "pause",
            halted: true,
            chipId,
          };
        }
        if (result.finished || this.finished) {
          return { line: result.line, env: this.snapshotEnv(), errors, finished: true, stoppedReason: "step", chipId };
        }
        if (this.getSpValue(chipId) < startSp || result.yielded) {
          return { line: result.line, env: this.snapshotEnv(), errors, stoppedReason: "step", chipId };
        }
      }
      return { line: this.getCurrentLine(), env: this.snapshotEnv(), errors, stoppedReason: "step", chipId };
    }

    const startLine = this.getCurrentLocation(chipId).line;
    const startOffset = this.getCurrentIcxOffset(chipId);
    const findRange = (offset: number) =>
      sourceMap.functionRanges.find((range) => offset >= range.start && offset < range.end);
    const startRange = findRange(startOffset);
    const budget = kind === "next" ? 200 : 300;
    const errors: string[] = [];

    for (let i = 0; i < budget; i++) {
      if (shouldPause()) {
        return { line: this.getCurrentLine(chipId), env: this.snapshotEnv(), errors, chipId, stoppedReason: "pause" };
      }

      if (i > 0) {
        const hit = this.findBreakpointAtCurrentPc();
        if (hit) {
          this.lastBreakpointExec.set(hit.chipId, hit.execIdx);
          return {
            line: this.getCurrentLine(hit.chipId),
            env: this.snapshotEnv(),
            errors,
            chipId: hit.chipId,
            stoppedReason: "breakpoint",
          };
        }
      }

      const result = await this.step(false);
      if (!result) return null;
      errors.push(...result.errors);

      const postHit = this.findBreakpointAtCurrentPc();
      if (postHit) {
        this.lastBreakpointExec.set(postHit.chipId, postHit.execIdx);
        return {
          line: this.getCurrentLine(postHit.chipId),
          env: this.snapshotEnv(),
          errors,
          chipId: postHit.chipId,
          stoppedReason: "breakpoint",
        };
      }

      if (result.halted) {
        return {
          line: result.line,
          env: this.snapshotEnv(),
          errors,
          chipId,
          stoppedReason: "pause",
          halted: true,
        };
      }
      if (result.finished || this.finished) {
        return {
          line: result.line,
          env: this.snapshotEnv(),
          errors,
          chipId,
          finished: true,
          stoppedReason: "step",
        };
      }
      if (result.yielded) {
        return {
          line: this.getCurrentLine(chipId),
          env: this.snapshotEnv(),
          errors,
          chipId,
          stoppedReason: "yield",
        };
      }

      const location = this.getCurrentLocation(chipId);
      const currentRange = findRange(this.getCurrentIcxOffset(chipId));
      if (kind === "next" && location.line !== startLine) {
        const stayedInSameFunction = startRange !== undefined && currentRange === startRange;
        const stayedAtTopLevel = startRange === undefined && currentRange === undefined;
        if (stayedInSameFunction || stayedAtTopLevel || currentRange === undefined) {
          return { line: location.line, env: this.snapshotEnv(), errors, chipId, stoppedReason: "step" };
        }
      }
      if (kind === "out") {
        const leftFunction = startRange !== undefined && currentRange !== startRange;
        const movedLineAtTopLevel = startRange === undefined && location.line !== startLine;
        if (leftFunction || movedLineAtTopLevel) {
          return { line: location.line, env: this.snapshotEnv(), errors, chipId, stoppedReason: "step" };
        }
      }
    }

    return { line: this.getCurrentLine(chipId), env: this.snapshotEnv(), errors, chipId, stoppedReason: "step" };
  }

  private matchBreakpoint(chipId: number, execIdx: number): boolean {
    const chipBreakpoints = this.breakpoints.get(chipId);
    if (!chipBreakpoints?.has(execIdx)) return false;
    const condition = chipBreakpoints.get(execIdx);
    return !condition || this.evaluateCondition(condition);
  }

  private findBreakpointAtCurrentPc(): { chipId: number; execIdx: number } | null {
    for (const chipId of this.getChipIds()) {
      const runner = this.getRunnerForChip(chipId);
      if (!runner) continue;
      const execIdx = runner.context.getNextLineIndex();
      if (this.matchBreakpoint(chipId, execIdx)) return { chipId, execIdx };
    }
    return null;
  }

  // Collect errors from all runners with deduplication
  private collectAllErrors(): string[] {
    const errors: string[] = [];

    for (const runner of this.runners) {
      runner.context.collectErrors();

      const chipId = runner.realContext.housing?.chip?.id ?? 0;
      const chipFile = this.chipFiles.get(chipId) ?? `chip ${chipId}`;
      const sourceMap = this.chipSourceMaps.get(chipId);
      for (const error of runner.context.errors) {
        if (this.seenErrorIds.has(error.id)) continue;
        this.seenErrorIds.add(error.id);
        let msg: string;
        const entry =
          sourceMap && error.line !== undefined
            ? sourceMap.entries.find((candidate) => candidate?.outputLine === error.line)
            : undefined;
        if (sourceMap && entry && error.line !== undefined) {
          const offset = Math.max(0, Math.min(entry.sourceStart, sourceMap.source.length));
          const before = sourceMap.source.slice(0, offset);
          const icxLine = before.split(/\r\n|\n|\r/).length;
          const lastBreak = Math.max(before.lastIndexOf("\n"), before.lastIndexOf("\r"));
          const icxColumn = offset - lastBreak;
          msg = `[${error.severity}] ${sourceMap.sourcePath}:${icxLine}:${icxColumn} (IC10 line ${error.line}) ${error.code}: ${error.message}`;
        } else {
          msg = `[${error.severity}] ${formatSourceError(chipFile, error)}`;
        }
        errors.push(msg);
        console.error("[SESSION]", msg);
      }
    }

    return errors;
  }

  getCurrentLine(chipId?: number): number {
    return this.getCurrentLocation(chipId).line;
  }

  getCurrentLocation(chipId = this.mainChipId): SourceLocation {
    const runner = this.getRunnerForChip(chipId);
    const fallbackPath = this.chipSourceMaps.get(chipId)?.sourcePath ?? this.chipFiles.get(chipId) ?? "";
    if (!runner) return { path: fallbackPath, line: 1, column: 1 };
    const execIdx = runner.context.getNextLineIndex();
    const outputLine =
      runner.lines[execIdx]?.position ??
      runner.context.executeLine?.position ??
      runner.lines[runner.lines.length - 1]?.position ??
      Math.max(0, execIdx - 1);
    const sourceMap = this.chipSourceMaps.get(chipId);
    if (!sourceMap) return { path: fallbackPath, line: outputLine + 1, column: 1 };
    const entry = this.findSourceMapEntry(sourceMap, outputLine);
    const offset = Math.max(0, Math.min(entry?.sourceStart ?? sourceMap.source.length, sourceMap.source.length));
    const before = sourceMap.source.slice(0, offset);
    const line = before.split(/\r\n|\n|\r/).length;
    const lastBreak = Math.max(before.lastIndexOf("\n"), before.lastIndexOf("\r"));
    return { path: sourceMap.sourcePath, line, column: offset - lastBreak };
  }

  private findSourceMapEntry(sourceMap: ChipSourceMap, outputLine: number): SourceMapEntry | undefined {
    const entries = sourceMap.entries;
    const direct = entries[outputLine];
    if (direct?.outputLine === outputLine) return direct;
    for (let index = Math.min(outputLine, entries.length - 1); index >= 0; index--) {
      const entry = entries[index];
      if (entry && entry.outputLine <= outputLine) return entry;
    }
    return entries.find((entry) => Boolean(entry));
  }

  getIcxVariableValue(
    expression: string,
    chipId = this.mainChipId,
    sourceOffset?: number,
  ): IcxDebugVariableValue | undefined {
    const sourceMap = this.chipSourceMaps.get(chipId);
    if (!sourceMap) return undefined;

    const sharedMatch = expression.match(/^([A-Za-z_]\w*)\.([A-Za-z_]\w*)$/);
    const indexMatch = expression.match(/^([A-Za-z_]\w*)\[(\d+)\]$/);
    const lengthMatch = expression.match(/^([A-Za-z_]\w*)\.length$/);
    const name = lengthMatch?.[1] ?? indexMatch?.[1] ?? sharedMatch?.[2] ?? expression;
    let variable: IcxDebugVariable | undefined;

    if (sharedMatch && !lengthMatch) {
      variable = sourceMap.variables.find(
        (candidate) => candidate.shared && candidate.housing === sharedMatch[1] && candidate.name === name,
      );
    } else {
      const offset = sourceOffset ?? this.getCurrentIcxOffset(chipId);
      const candidates = sourceMap.variables
        .filter(
          (candidate) =>
            candidate.housing === sourceMap.housing &&
            candidate.name === name &&
            (candidate.location.kind === "constant" || candidate.declarationStart <= offset) &&
            candidate.scopeStart <= offset &&
            offset <= candidate.scopeEnd,
        )
        .sort((left, right) => left.scopeEnd - left.scopeStart - (right.scopeEnd - right.scopeStart));
      variable = candidates[0];
    }
    if (!variable) return undefined;

    if (lengthMatch) {
      if (variable.arrayLength === undefined) return undefined;
      return this.withSharedMetadata(variable, { value: variable.arrayLength, location: `${variable.name}.length` });
    }

    if (variable.location.kind === "constant") {
      return this.withSharedMetadata(variable, { value: variable.location.value, location: "const" });
    }

    if (variable.location.kind === "register") {
      const value = this.getRegisters(chipId)[variable.location.register];
      if (value === undefined) return undefined;
      return this.withSharedMetadata(variable, { value, location: variable.location.register });
    }

    const { address, device } = variable.location;
    const memoryName = device ?? "db";
    if (variable.arrayLength !== undefined && !indexMatch) {
      const values = Array.from(
        { length: variable.arrayLength },
        (_, index) => this.readIcxMemory(chipId, address + index, device) ?? 0,
      );
      const lastAddress = address + Math.max(0, variable.arrayLength - 1);
      return this.withSharedMetadata(variable, {
        value: values,
        location: `${memoryName}[${address}..${lastAddress}]`,
      });
    }

    const elementAddress = indexMatch ? address + Number(indexMatch[2]) : address;
    if (indexMatch && Number(indexMatch[2]) >= (variable.arrayLength ?? 0)) return undefined;
    const value = this.readIcxMemory(chipId, elementAddress, device);
    if (value === undefined) return undefined;
    return this.withSharedMetadata(variable, { value, location: `${memoryName}[${elementAddress}]` });
  }

  private withSharedMetadata(variable: IcxDebugVariable, result: IcxDebugVariableValue): IcxDebugVariableValue {
    return variable.shared ? { ...result, shared: true, housing: variable.housing } : result;
  }

  private getCurrentIcxOffset(chipId: number): number {
    const sourceMap = this.chipSourceMaps.get(chipId);
    const runner = this.getRunnerForChip(chipId);
    if (!sourceMap || !runner) return 0;
    const execIdx = runner.context.getNextLineIndex();
    const outputLine =
      runner.lines[execIdx]?.position ??
      runner.context.executeLine?.position ??
      runner.lines[runner.lines.length - 1]?.position ??
      Math.max(0, execIdx - 1);
    return this.findSourceMapEntry(sourceMap, outputLine)?.sourceStart ?? 0;
  }

  private readIcxMemory(chipId: number, address: number, deviceName?: string): number | undefined {
    if (!deviceName || deviceName.toLowerCase() === "db") {
      return this.getStack(chipId).values[`[${address}]`];
    }
    const housing = this.getRunnerForChip(chipId)?.realContext.housing;
    if (!housing) return undefined;
    const alias = housing.chip?.defines.get(deviceName);
    const target = alias?.type === "alias" ? String(alias.value) : deviceName;
    const match = target.match(/^d([0-5])$/i);
    if (!match) return undefined;
    return housing.connectedDevices.get(Number(match[1]))?.memory?.get(address);
  }

  // Get register values for a specific chip (defaults to main chip)
  getRegisters(chipId?: number): Record<string, number> {
    const targetId = chipId ?? this.mainChipId;
    const runner = this.getRunnerForChip(targetId);
    if (!runner) return {};

    const regs: Record<string, number> = {};
    for (let i = 0; i < 18; i++) {
      regs[`r${i}`] = 0;
    }
    regs.sp = 0;
    regs.ra = 0;

    const chip = runner.realContext.housing?.chip;
    if (chip) {
      for (let i = 0; i < 18; i++) {
        regs[`r${i}`] = chip.registers.get(i) ?? 0;
      }
      regs.sp = chip.registers.get(chip.SP) ?? 0;
      regs.ra = chip.registers.get(chip.RA) ?? 0;
    }

    return regs;
  }

  // Get device properties for a specific chip (defaults to main chip)
  getDevices(chipId?: number): Record<string, Record<string, any>> {
    const targetId = chipId ?? this.mainChipId;
    const runner = this.getRunnerForChip(targetId);
    if (!runner) return {};

    const devices: Record<string, Record<string, any>> = {};
    const housing = runner.realContext.housing;

    if (housing) {
      devices.db = this.serializeDevice(housing);
      const knownDevices = new Set<Device>([housing]);

      let pinIndex = 0;
      for (const [, device] of housing.connectedDevices) {
        if (pinIndex >= 6) break;
        devices[`d${pinIndex}`] = this.serializeDevice(device);
        knownDevices.add(device);
        pinIndex++;
      }

      for (const { network } of housing.ports) {
        for (const device of network.devices) {
          if (knownDevices.has(device)) continue;
          devices[`${device.name.toString()} [${device.id}]`] = this.serializeDevice(device);
          knownDevices.add(device);
        }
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

  // Get alias definitions for a specific chip (defaults to main chip)
  getAliases(chipId?: number): Record<string, string> {
    const targetId = chipId ?? this.mainChipId;
    const runner = this.getRunnerForChip(targetId);
    if (!runner) return {};

    const aliases: Record<string, string> = {};
    const chip = runner.realContext.housing?.chip;
    if (chip?.defines) {
      for (const [name, define] of chip.defines) {
        if (define.type === "alias") {
          aliases[name] = String(define.value);
        }
      }
    }
    return aliases;
  }

  // Get define/const definitions declared in user code (defaults to main chip)
  getDefines(chipId?: number): Record<string, { type: string; value: string }> {
    const targetId = chipId ?? this.mainChipId;
    const runner = this.getRunnerForChip(targetId);
    if (!runner) return {};

    const defines: Record<string, { type: string; value: string }> = {};
    const sourceMap = this.chipSourceMaps.get(targetId);
    for (const variable of sourceMap?.variables ?? []) {
      if (variable.location.kind === "constant") {
        defines[variable.name] = { type: "const", value: String(variable.location.value) };
      }
    }

    const chip = runner.realContext.housing?.chip;
    if (!chip?.defines) return defines;

    // Parse source code to find user-declared define names
    const userDefineNames = this.getUserDefineNames(targetId);
    if (userDefineNames.size === 0) return defines;

    for (const name of userDefineNames) {
      const define = chip.defines.get(name);
      if (define) {
        defines[name] = { type: define.type, value: define.value };
      }
    }
    return defines;
  }

  // Extract define names from source code for a specific chip
  private getUserDefineNames(chipId: number): Set<string> {
    const chipFilePath = this.chipFiles.get(chipId);
    if (!chipFilePath) return new Set();

    try {
      const code = fs.readFileSync(chipFilePath, "utf-8");
      const lines = code.split("\n");
      const names = new Set<string>();

      for (const line of lines) {
        const trimmed = line.trim();
        // Match: define <name> <value>
        const match = trimmed.match(/^define\s+(\w+)\s+/i);
        if (match) {
          names.add(match[1]);
        }
      }

      return names;
    } catch {
      return new Set();
    }
  }

  // Get stack contents for a specific chip (defaults to main chip)
  getStack(chipId?: number): { sp: number; stackLength: number; values: Record<string, number> } {
    const targetId = chipId ?? this.mainChipId;
    const runner = this.getRunnerForChip(targetId);
    if (!runner) return { sp: 0, stackLength: 0, values: {} };

    const chip = runner.realContext.housing?.chip;
    if (!chip) return { sp: 0, stackLength: 0, values: {} };

    const sp = chip.registers.get(chip.SP) ?? 0;
    const stackLength = chip.stack_length;
    const values: Record<string, number> = {};

    for (let i = 0; i < stackLength; i++) {
      values[`[${i}]`] = chip.memory.get(i);
    }

    return { sp, stackLength, values };
  }

  // Get network properties visible to a specific chip (defaults to main chip)
  getNetworkProps(chipId?: number): Record<string, Record<string, number>> {
    const targetId = chipId ?? this.mainChipId;
    if (!this.lastEnv) return {};

    const networks = getNetworksForChip(this.lastEnv, targetId);
    const result: Record<string, Record<string, number>> = {};
    for (const net of networks) {
      result[net.networkId] = net.props;
    }
    return result;
  }

  setBreakpoints(
    sourcePath: string,
    breakpoints: Array<{ line: number; condition?: string }>,
  ): Array<{ verified: boolean; line: number }> {
    const normalizedPath = path.normalize(sourcePath);
    this.breakpointRequests.set(normalizedPath, breakpoints);
    this.applyBreakpoints();
    return breakpoints.map((breakpoint) => {
      const verified = this.runners.some((runner) => {
        const chipId = runner.realContext.housing?.chip?.id ?? 0;
        const execIdx = this.sourceLineToExec(chipId, normalizedPath, breakpoint.line);
        return execIdx !== undefined && this.breakpoints.get(chipId)?.has(execIdx) === true;
      });
      return { verified, line: breakpoint.line };
    });
  }

  private applyBreakpoints(): void {
    this.breakpoints.clear();
    for (const [sourcePath, requests] of this.breakpointRequests) {
      for (const breakpoint of requests) {
        for (const runner of this.runners) {
          const chipId = runner.realContext.housing?.chip?.id ?? 0;
          const execIdx = this.sourceLineToExec(chipId, sourcePath, breakpoint.line);
          if (execIdx === undefined) continue;
          let chipBreakpoints = this.breakpoints.get(chipId);
          if (!chipBreakpoints) {
            chipBreakpoints = new Map<number, string | undefined>();
            this.breakpoints.set(chipId, chipBreakpoints);
          }
          chipBreakpoints.set(execIdx, breakpoint.condition);
        }
      }
    }
  }

  removeAllBreakpoints(): void {
    this.breakpointRequests.clear();
    this.breakpoints.clear();
  }

  private sourceLineToExec(chipId: number, sourcePath: string, line: number): number | undefined {
    const runner = this.getRunnerForChip(chipId);
    if (!runner) return undefined;
    const sourceMap = this.chipSourceMaps.get(chipId);
    if (!sourceMap) {
      if (path.normalize(this.chipFiles.get(chipId) ?? "") !== path.normalize(sourcePath)) return undefined;
      const execIdx = runner.lines.findIndex((candidate) => candidate.position === line - 1);
      return execIdx >= 0 ? execIdx : undefined;
    }
    if (path.normalize(sourceMap.sourcePath) !== path.normalize(sourcePath)) return undefined;
    const targetLine = line - 1;
    const matches = sourceMap.entries
      .map((entry) => ({
        entry,
        startLine: this.offsetToLine(sourceMap.source, entry.sourceStart),
        endLine: this.offsetToLine(sourceMap.source, entry.sourceEnd),
      }))
      .filter(({ startLine, endLine }) => targetLine >= startLine && targetLine <= endLine)
      .sort((left, right) => {
        const leftExact = left.startLine === targetLine && left.endLine === targetLine ? 0 : 1;
        const rightExact = right.startLine === targetLine && right.endLine === targetLine ? 0 : 1;
        if (leftExact !== rightExact) return leftExact - rightExact;
        const leftStarts = left.startLine === targetLine ? 0 : 1;
        const rightStarts = right.startLine === targetLine ? 0 : 1;
        if (leftStarts !== rightStarts) return leftStarts - rightStarts;
        return left.entry.sourceEnd - left.entry.sourceStart - (right.entry.sourceEnd - right.entry.sourceStart);
      });
    for (const { entry } of matches) {
      const execIdx = runner.lines.findIndex((candidate) => candidate.position === entry.outputLine);
      if (execIdx >= 0) return execIdx;
    }
    return undefined;
  }

  private offsetToLine(source: string, offset: number): number {
    return source.slice(0, Math.max(0, Math.min(offset, source.length))).split(/\r\n|\n|\r/).length - 1;
  }

  // Evaluate a conditional breakpoint expression
  // Supports: "r0 > 5", "Temperature > 100", "d0.Temperature > 100"
  private evaluateCondition(condition: string): boolean {
    try {
      const match = condition.match(/^\s*(.+?)\s*(==|!=|>=|<=|>|<)\s*(.+?)\s*$/);
      if (!match) return true; // Unparseable → stop

      const left = this.resolveOperand(match[1]);
      const op = match[2];
      const right = this.resolveOperand(match[3]);

      switch (op) {
        case "==":
          return left === right;
        case "!=":
          return left !== right;
        case ">":
          return left > right;
        case "<":
          return left < right;
        case ">=":
          return left >= right;
        case "<=":
          return left <= right;
        default:
          return true;
      }
    } catch {
      return true; // Error evaluating → stop
    }
  }

  // Resolve an operand to a number value
  // Supports: registers (r0-r17, sp, ra), numbers, aliases, device properties (d0.PropName or db.PropName)
  private resolveOperand(token: string): number {
    const t = token.trim();

    // Register lookup
    const regs = this.getRegisters();
    if (t in regs) return regs[t];

    // Device property: d0.Temperature or db:Temperature
    const devMatch = t.match(/^([a-z]\w*)[.:](.+)$/i);
    if (devMatch) {
      const devName = devMatch[1].toLowerCase();
      const propName = devMatch[2];
      const devices = this.getDevices();
      const device = devices[devName] ?? devices[devMatch[1]];
      if (device && propName in device) {
        const val = device[propName];
        if (typeof val === "number") return val;
        const parsed = Number(val);
        if (!Number.isNaN(parsed)) return parsed;
      }
    }

    // Alias lookup
    const aliases = this.getAliases();
    if (t in aliases) return Number(aliases[t]) || 0;

    // Define lookup
    const defines = this.getDefines();
    if (t in defines) return Number(defines[t].value) || 0;

    // Numeric literal (decimal, hex, binary)
    const parsed = Number(t);
    if (!Number.isNaN(parsed)) return parsed;

    return 0;
  }

  private clearSleepHandlers(): void {
    for (const runner of this.runners) {
      (runner.realContext as SleepContext).sleepHandler = undefined;
    }
  }

  async dispose(): Promise<void> {
    this.finished = true;
    this.clearSleepHandlers();
    await this.pluginHost.dispose();
  }

  isFinished(): boolean {
    return this.finished;
  }

  private async ensureI18nReady(locale: string): Promise<void> {
    await ensureI18nInitialized(locale.toLowerCase().startsWith("ru") ? "ru" : "en");
  }
}
