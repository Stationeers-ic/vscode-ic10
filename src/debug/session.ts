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

function formatSourceError(filePath: string, error: Ic10Error): string {
  const line = error.line === undefined ? "?" : error.line + 1;
  const column = error.start === undefined ? "?" : error.start + 1;
  return `${path.basename(filePath)}:${line}:${column} ${error.code}: ${error.message}`;
}

export class IC10DebugSession {
  private builder: Builer | null = null;
  private runners: Ic10Runner[] = [];
  private sourceLines: string[] = [];
  private execToSource: number[] = [];
  private sourceToExec: number[] = [];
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
    await this.pluginHost.dispose();
    this.finished = false;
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
            this.sourceLines = code.split("\n");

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

    // Ensure runners are in real context for debugging
    for (const runner of this.runners) {
      runner.switchContext("real");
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

    // Build line mappings for main chip
    if (mainRunner) {
      this.execToSource = mainRunner.lines.map((line) => line.position);
      this.sourceToExec = new Array(this.sourceLines.length).fill(-1);
      for (let i = 0; i < this.execToSource.length; i++) {
        this.sourceToExec[this.execToSource[i]] = i;
      }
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
    this.chipSourceMaps.set(chipId, {
      sourcePath: debugSource.sourcePath,
      entries: output.sourceMap,
      source: fs.readFileSync(debugSource.sourcePath, "utf-8"),
      housing: output.name,
      variables: output.variables ?? [],
      consoleEvents: output.consoleEvents ?? [],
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
  async step(): Promise<{ line: number; env: EnvSchema; errors: string[] } | null> {
    if (this.finished || this.runners.length === 0) return null;

    try {
      // Step ALL runners
      let anyHasMore = false;
      for (const runner of this.runners) {
        this.emitConsoleEvents(runner.realContext.housing?.chip?.id ?? 0);
        const hasMore = await runner.step();
        if (hasMore) anyHasMore = true;
      }

      await this.pluginHost.tick();

      // Collect errors from all runners
      const errors = this.collectAllErrors();

      // Update environment
      this.lastEnv = this.builder?.toData(true) ?? null;

      if (!anyHasMore) {
        await this.dispose();
        return null;
      }

      // Get current line (main chip)
      const line = this.getCurrentLine();

      return { line, env: this.lastEnv ?? ({} as EnvSchema), errors };
    } catch (e: any) {
      this.finished = true;
      await this.pluginHost.dispose().catch(() => {});
      console.error("[SESSION] step error:", e.message);
      throw e;
    }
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

  async continue(shouldPause: () => boolean = () => false): Promise<{
    line: number;
    stopped: boolean;
    reason: "breakpoint" | "pause" | null;
    env: EnvSchema;
    errors: string[];
    chipId?: number;
  } | null> {
    if (this.finished || this.runners.length === 0) return null;

    let steps = 0;
    while (!this.finished) {
      if (shouldPause()) {
        return {
          line: this.getCurrentLine(),
          stopped: true,
          reason: "pause",
          env: this.lastEnv ?? ({} as EnvSchema),
          errors: [],
        };
      }

      const result = await this.step();
      if (!result) break;
      steps++;

      for (const runner of this.runners) {
        const chipId = runner.realContext.housing?.chip?.id ?? 0;
        const execIdx = runner.context.getNextLineIndex();
        const chipBreakpoints = this.breakpoints.get(chipId);
        if (!chipBreakpoints?.has(execIdx)) continue;
        const condition = chipBreakpoints.get(execIdx);
        if (!condition || this.evaluateCondition(condition)) {
          return {
            line: this.getCurrentLine(chipId),
            stopped: true,
            reason: "breakpoint",
            env: result.env,
            errors: result.errors,
            chipId,
          };
        }
      }

      if (steps % 50 === 0) {
        await new Promise<void>((resolve) => setImmediate(resolve));
      }
    }

    const env = this.lastEnv ?? ({} as EnvSchema);
    return { line: this.getCurrentLine(), stopped: false, reason: null, env, errors: [] };
  }

  // Collect errors from all runners with deduplication
  private collectAllErrors(): string[] {
    const errors: string[] = [];

    for (const runner of this.runners) {
      // Collect errors from network
      runner.context.collectErrors();

      // Get errors from context
      const chipId = runner.realContext.housing?.chip?.id ?? 0;
      const chipFile = this.chipFiles.get(chipId) ?? `chip ${chipId}`;
      for (const error of runner.context.errors) {
        if (!this.seenErrorIds.has(error.id)) {
          this.seenErrorIds.add(error.id);
          const msg = `[${error.severity}] ${formatSourceError(chipFile, error)}`;
          errors.push(msg);
          console.error("[SESSION]", msg);
        }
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
    const outputLine = runner.lines[execIdx]?.position ?? this.execToSource[execIdx] ?? 0;
    const sourceMap = this.chipSourceMaps.get(chipId);
    if (!sourceMap) return { path: fallbackPath, line: outputLine + 1, column: 1 };
    const entry = sourceMap.entries[outputLine] ?? sourceMap.entries[0];
    const offset = Math.max(0, Math.min(entry?.sourceStart ?? 0, sourceMap.source.length));
    const before = sourceMap.source.slice(0, offset);
    const line = before.split(/\r\n|\n|\r/).length;
    const lastBreak = Math.max(before.lastIndexOf("\n"), before.lastIndexOf("\r"));
    return { path: sourceMap.sourcePath, line, column: offset - lastBreak };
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
    const outputLine = runner.lines[execIdx]?.position ?? this.execToSource[execIdx] ?? 0;
    return (sourceMap.entries[outputLine] ?? sourceMap.entries[0])?.sourceStart ?? 0;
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
    for (const entry of sourceMap.entries) {
      const startLine = this.offsetToLine(sourceMap.source, entry.sourceStart);
      const endLine = this.offsetToLine(sourceMap.source, entry.sourceEnd);
      if (line < startLine + 1 || line > endLine + 1) continue;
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

  async dispose(): Promise<void> {
    this.finished = true;
    await this.pluginHost.dispose();
  }

  isFinished(): boolean {
    return this.finished;
  }

  private async ensureI18nReady(locale: string): Promise<void> {
    await ensureI18nInitialized(locale.toLowerCase().startsWith("ru") ? "ru" : "en");
  }
}
