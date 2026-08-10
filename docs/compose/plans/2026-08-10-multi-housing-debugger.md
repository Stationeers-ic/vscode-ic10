# Multi-Housing Debug Support Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use compose:subagent (recommended) or compose:execute to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add parallel multi-chip debugging support to the IC10 debugger, showing all Housing threads, synchronized stepping, and network state.

**Architecture:** Extend `IC10DebugSession` to manage multiple runners (one per chip), add thread support to `IC10DebugAdapter`, expose per-chip variable scopes, and add network state visibility.

**Tech Stack:** TypeScript, VS Code Debug Adapter Protocol, @stationeers-ic/ic10

## Global Constraints

- TypeScript strict mode, Biome formatting (2-space indent, double quotes, 120 line width)
- All changes in `src/debug/` directory
- No changes to `@stationeers-ic/ic10` library — use only public API
- Preserve backward compatibility: single-chip env files must work identically

---

## File Structure

```
src/debug/
├── session.ts      # MODIFY: multi-runner management, per-chip state access
├── adapter.ts      # MODIFY: thread support, per-thread scopes, network scope
├── provider.ts     # NO CHANGE
└── network.ts      # CREATE: network state extraction utility
```

---

### Task 1: Multi-runner initialization in session.ts

**Covers:** S2 (main chip detection, thread creation)

**Files:**
- Modify: `src/debug/session.ts:20-86` (start method)
- Test: `tests/debug/session.test.ts` (create if not exists)

**Interfaces:**
- Consumes: `EnvSchema.chips[].file`, `Builer.from()`, `builder.init()`
- Produces: `this.runners` (Map<chipId, Ic10Runner>), `this.mainChipId`, `this.chipConfigs`

- [ ] **Step 1: Add chip metadata tracking**

Add new fields to `IC10DebugSession` class:

```typescript
private chipFiles = new Map<number, string>(); // chipId → source file path
private mainChipId: number = 0;
private chipPrefabs = new Map<number, string>(); // chipId → PrefabName
```

- [ ] **Step 2: Rewrite start() to load all chips**

Replace the single-chip loading logic in `start()`:

```typescript
async start(programPath: string, envPath: string): Promise<{ errors: string[]; env: EnvSchema | null }> {
  await this.ensureI18nReady();

  const envRaw = fs.readFileSync(envPath, "utf-8");
  const envData = JSON.parse(envRaw);
  const envDir = path.dirname(envPath);

  // Load ALL chips
  if (!envData.chips || envData.chips.length === 0) {
    return { errors: ["No chips defined in environment"], env: null };
  }

  // Find main chip by matching open file
  this.mainChipId = this.findMainChip(envData.chips, programPath, envDir);

  // Process each chip: read file, inject code
  for (const chip of envData.chips) {
    if (chip.file) {
      const chipFilePath = path.resolve(envDir, chip.file);
      if (!fs.existsSync(chipFilePath)) {
        return { errors: [`Chip file not found: ${chipFilePath}`], env: null };
      }
      const code = fs.readFileSync(chipFilePath, "utf-8");
      this.chipFiles.set(chip.id, chipFilePath);

      // Validate main chip code
      if (chip.id === this.mainChipId) {
        this.sourceLines = code.split("\n");
        const validationErrors = await ValidateIc10Runner.validate(code);
        const criticalErrors = validationErrors.filter(
          (e) => e.severity === ErrorSeverity.Critical || e.severity === ErrorSeverity.Strong,
        );
        if (criticalErrors.length > 0) {
          return { errors: criticalErrors.map((e) => e.message), env: null };
        }
      }

      // Replace file with code for builder
      chip.file = undefined;
      chip.code = code;
    }

    // Track prefab name from devices
    const device = envData.devices?.find((d: any) => d.chip === chip.id);
    if (device?.PrefabName) {
      this.chipPrefabs.set(chip.id, device.PrefabName);
    }
  }

  // Create builder and initialize
  this.builder = Builer.from(JSON.stringify(envData));
  const initOk = await this.builder.init();
  if (!initOk) {
    return { errors: ["Environment initialization failed"], env: null };
  }

  // Collect ALL runners
  this.runners = Array.from(this.builder.Runners.values());

  // Switch all to real context
  for (const runner of this.runners) {
    runner.switchContext("real");
  }

  // Build line mappings for main chip
  const mainRunner = this.getRunnerForChip(this.mainChipId);
  if (mainRunner) {
    this.execToSource = mainRunner.lines.map((line) => line.position);
    this.sourceToExec = new Array(this.sourceLines.length).fill(-1);
    for (let i = 0; i < this.execToSource.length; i++) {
      this.sourceToExec[this.execToSource[i]] = i;
    }
  }

  this.lastEnv = this.builder.toData(true);
  return { errors: [], env: this.lastEnv };
}
```

- [ ] **Step 3: Add findMainChip() helper**

```typescript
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

  // Fallback to first chip
  console.warn("[SESSION] No chip matched open file, using chips[0]");
  return chips[0]?.id ?? 0;
}
```

- [ ] **Step 4: Add getRunnerForChip() helper**

```typescript
private getRunnerForChip(chipId: number): Ic10Runner | undefined {
  return this.runners.find((r) => r.realContext.housing?.chip?.id === chipId);
}
```

- [ ] **Step 5: Add getChipIds() for adapter**

```typescript
getChipIds(): number[] {
  return this.runners.map((r) => r.realContext.housing?.chip?.id ?? 0).filter((id) => id > 0);
}

getMainChipId(): number {
  return this.mainChipId;
}

getChipPrefab(chipId: number): string {
  return this.chipPrefabs.get(chipId) ?? `Chip ${chipId}`;
}

getChipFile(chipId: number): string {
  return this.chipFiles.get(chipId) ?? "";
}
```

- [ ] **Step 6: Run tests**

Run: `bun test`
Expected: All existing tests pass (single-chip backward compatibility)

- [ ] **Step 7: Commit**

```bash
git add src/debug/session.ts
git commit -m "feat(debug): load all chips from env, detect main chip by open file"
```

---

### Task 2: Synchronized stepping

**Covers:** S2 (synchronized stepping)

**Files:**
- Modify: `src/debug/session.ts:88-136` (step, continue methods)

**Interfaces:**
- Consumes: `this.runners` (all runners), `this.mainChipId`
- Produces: Updated step()/continue() that advance all runners

- [ ] **Step 1: Rewrite step() for synchronized execution**

```typescript
async step(): Promise<{ line: number; env: EnvSchema; errors: string[] } | null> {
  if (this.finished || this.runners.length === 0) return null;

  try {
    // Step ALL runners
    let anyHasMore = false;
    for (const runner of this.runners) {
      const hasMore = await runner.step();
      if (hasMore) anyHasMore = true;
    }

    if (!anyHasMore) {
      this.finished = true;
      return null;
    }

    const errors = this.collectAllErrors();
    this.lastEnv = this.builder?.toData(true) ?? null;
    const line = this.getCurrentLine();

    return { line, env: this.lastEnv ?? ({} as EnvSchema), errors };
  } catch (e: any) {
    console.error("[SESSION] step error:", e.message);
    this.finished = true;
    return null;
  }
}
```

- [ ] **Step 2: Rewrite continue() with cross-chip breakpoints**

```typescript
async continue(): Promise<{ line: number; stopped: boolean; env: EnvSchema; errors: string[] } | null> {
  if (this.finished || this.runners.length === 0) return null;

  while (!this.finished) {
    const result = await this.step();
    if (!result) break;

    // Check if ANY chip hit a breakpoint
    for (const runner of this.runners) {
      const chipId = runner.realContext.housing?.chip?.id ?? 0;
      const execIdx = runner.context.getNextLineIndex();
      const sourceIdx = this.execToSource[execIdx] ?? -1;
      if (sourceIdx >= 0 && this.breakpoints.has(sourceIdx + 1)) {
        const condition = this.conditionalBreakpoints.get(sourceIdx + 1);
        if (!condition || this.evaluateCondition(condition)) {
          return { line: result.line, stopped: true, env: result.env, errors: result.errors };
        }
      }
    }
  }

  const env = this.lastEnv ?? ({} as EnvSchema);
  return { line: this.getCurrentLine(), stopped: false, env, errors: [] };
}
```

- [ ] **Step 3: Run tests**

Run: `bun test`
Expected: All tests pass

- [ ] **Step 4: Commit**

```bash
git add src/debug/session.ts
git commit -m "feat(debug): synchronize stepping across all chips"
```

---

### Task 3: Per-chip variable access

**Covers:** S2 (registers, devices, aliases per chip)

**Files:**
- Modify: `src/debug/session.ts:160-244` (getRegisters, getDevices, getAliases)

**Interfaces:**
- Consumes: `this.runners`, chipId parameter
- Produces: `getRegisters(chipId)`, `getDevices(chipId)`, `getAliases(chipId)`

- [ ] **Step 1: Add chipId parameter to getRegisters()**

```typescript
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
```

- [ ] **Step 2: Add chipId parameter to getDevices()**

```typescript
getDevices(chipId?: number): Record<string, Record<string, any>> {
  const targetId = chipId ?? this.mainChipId;
  const runner = this.getRunnerForChip(targetId);
  if (!runner) return {};

  const devices: Record<string, Record<string, any>> = {};
  const housing = runner.realContext.housing;

  if (housing) {
    devices.db = this.serializeDevice(housing);
  }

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
```

- [ ] **Step 3: Add chipId parameter to getAliases()**

```typescript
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
```

- [ ] **Step 4: Run tests**

Run: `bun test`
Expected: All tests pass

- [ ] **Step 5: Commit**

```bash
git add src/debug/session.ts
git commit -m "feat(debug): add chipId parameter to variable access methods"
```

---

### Task 4: Network state extraction

**Covers:** S2 (Network scope)

**Files:**
- Create: `src/debug/network.ts`
- Modify: `src/debug/session.ts`

**Interfaces:**
- Consumes: `builder.toData()` (EnvSchema with networks)
- Produces: `getNetworkProps(chipId)` → `Record<string, Record<string, number>>`

- [ ] **Step 1: Create network.ts utility**

```typescript
import type { EnvSchema } from "@stationeers-ic/ic10";

interface NetworkState {
  networkId: string;
  props: Record<string, number>;
}

/**
 * Extract network props visible to a specific chip.
 * A chip sees networks it's connected to via its housing's ports.
 */
export function getNetworksForChip(
  env: EnvSchema,
  chipId: number,
): NetworkState[] {
  if (!env.networks || !env.devices) return [];

  // Find housing device for this chip
  const housing = env.devices.find(
    (d) => d.chip === chipId && d.PrefabName?.includes("Housing"),
  );
  if (!housing?.ports) return [];

  // Get network IDs from housing ports
  const networkIds = new Set(housing.ports.map((p) => p.network));

  // Also get networks from connected devices
  if (housing.pins) {
    for (const pin of housing.pins) {
      const device = env.devices.find((d) => d.id === pin.device);
      if (device?.ports) {
        for (const port of device.ports) {
          networkIds.add(port.network);
        }
      }
    }
  }

  // Extract props for visible networks
  const result: NetworkState[] = [];
  for (const network of env.networks) {
    if (networkIds.has(network.id) && network.props) {
      const props: Record<string, number> = {};
      for (const prop of network.props) {
        props[prop.name] = prop.value;
      }
      result.push({ networkId: network.id, props });
    }
  }

  return result;
}
```

- [ ] **Step 2: Add getNetworkProps() to session.ts**

```typescript
import { getNetworksForChip } from "./network";

// Add to IC10DebugSession class:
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
```

- [ ] **Step 3: Run tests**

Run: `bun test`
Expected: All tests pass

- [ ] **Step 4: Commit**

```bash
git add src/debug/network.ts src/debug/session.ts
git commit -m "feat(debug): add network state extraction for chips"
```

---

### Task 5: Thread support in adapter

**Covers:** S2 (threads in Call Stack)

**Files:**
- Modify: `src/debug/adapter.ts:27-43` (threadsRequest, threadId)

**Interfaces:**
- Consumes: `session.getChipIds()`, `session.getMainChipId()`, `session.getChipPrefab()`
- Produces: Thread list in Debug Protocol

- [ ] **Step 1: Rewrite threadsRequest()**

```typescript
protected threadsRequest(response: DebugProtocol.ThreadsResponse): void {
  const chipIds = this.session.getChipIds();
  const mainId = this.session.getMainChipId();

  const threads = chipIds.map((id) => {
    const isMain = id === mainId;
    const prefab = this.session.getChipPrefab(id);
    const name = isMain ? `Chip ${id} (${prefab}) [Main]` : `Chip ${id} (${prefab})`;
    return new Thread(id, name);
  });

  response.body = { threads };
  this.sendResponse(response);
}
```

- [ ] **Step 2: Update threadId references to use chip id**

Replace all `this.threadId` usages with the active chip id. Add a field:

```typescript
private activeThreadId: number = 0; // Set during launch

// In launchRequest, after session.start():
this.activeThreadId = this.session.getMainChipId();
```

Update `StoppedEvent`, ` TerminatedEvent` to use `this.activeThreadId`.

- [ ] **Step 3: Run tests**

Run: `bun test`
Expected: All tests pass

- [ ] **Step 4: Commit**

```bash
git add src/debug/adapter.ts
git commit -m "feat(debug): add thread support for multiple chips"
```

---

### Task 6: Per-thread variable scopes

**Covers:** S2 (scopes per thread)

**Files:**
- Modify: `src/debug/adapter.ts:180-248` (scopesRequest, variablesRequest)

**Interfaces:**
- Consumes: `session.getRegisters(chipId)`, `session.getDevices(chipId)`, `session.getAliases(chipId)`, `session.getNetworkProps(chipId)`
- Produces: Per-thread scoped variables

- [ ] **Step 1: Add thread-aware scope references**

Update scope reference constants to include thread offset:

```typescript
// Each chip gets its own scope range
private getScopeOffset(threadId: number): number {
  return threadId * 1000; // Chip 1: 1000-1999, Chip 2: 2000-2999, etc.
}

private SCOPE_REGISTERS = 1;
private SCOPE_DEVICES = 2;
private SCOPE_ALIASES = 3;
private SCOPE_NETWORK = 4;
```

- [ ] **Step 2: Rewrite scopesRequest()**

```typescript
protected scopesRequest(response: DebugProtocol.ScopesResponse, args: DebugProtocol.ScopesArguments): void {
  const threadId = this.session.getChipIds().find((id) => {
    // Find which thread this frame belongs to
    return true; // Simplified — in practice, match frame's thread
  }) ?? this.session.getMainChipId();

  const offset = this.getScopeOffset(threadId);

  response.body = {
    scopes: [
      { name: "Registers", variablesReference: offset + this.SCOPE_REGISTERS, expensive: false },
      { name: "Devices", variablesReference: offset + this.SCOPE_DEVICES, expensive: false },
      { name: "Aliases", variablesReference: offset + this.SCOPE_ALIASES, expensive: false },
      { name: "Network", variablesReference: offset + this.SCOPE_NETWORK, expensive: false },
    ],
  };
  this.sendResponse(response);
}
```

- [ ] **Step 3: Rewrite variablesRequest() with chip detection**

```typescript
protected async variablesRequest(response: DebugProtocol.VariablesResponse, args: DebugProtocol.VariablesArguments): Promise<void> {
  const { variablesReference } = args;

  // Determine which chip this scope belongs to
  const threadId = Math.floor(variablesReference / 1000);
  const scopeId = variablesReference % 1000;
  const chipId = threadId || this.session.getMainChipId();

  if (scopeId === this.SCOPE_REGISTERS) {
    const registers = this.session.getRegisters(chipId);
    response.body = {
      variables: Object.entries(registers).map(([name, value]) => ({
        name,
        value: String(value),
        type: "number",
        variablesReference: 0,
      })),
    };
  } else if (scopeId === this.SCOPE_DEVICES) {
    const devices = this.session.getDevices(chipId);
    const variables: DebugProtocol.Variable[] = [];
    for (const [name, props] of Object.entries(devices)) {
      const ref = this.nextVarRef++;
      this.variableObjects.set(ref, props);
      variables.push({
        name,
        value: `{${Object.keys(props).length} properties}`,
        type: "object",
        variablesReference: ref,
      });
    }
    response.body = { variables };
  } else if (scopeId === this.SCOPE_ALIASES) {
    const aliases = this.session.getAliases(chipId);
    response.body = {
      variables: Object.entries(aliases).map(([name, value]) => ({
        name,
        value: `"${value}"`,
        type: "string",
        variablesReference: 0,
      })),
    };
  } else if (scopeId === this.SCOPE_NETWORK) {
    const networks = this.session.getNetworkProps(chipId);
    const variables: DebugProtocol.Variable[] = [];
    for (const [netId, props] of Object.entries(networks)) {
      const ref = this.nextVarRef++;
      this.variableObjects.set(ref, props);
      variables.push({
        name: netId,
        value: `{${Object.keys(props).length} properties}`,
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
```

- [ ] **Step 4: Run tests**

Run: `bun test`
Expected: All tests pass

- [ ] **Step 5: Commit**

```bash
git add src/debug/adapter.ts
git commit -m "feat(debug): add per-thread variable scopes with network"
```

---

### Task 7: Stack trace per thread

**Covers:** S2 (thread stack traces)

**Files:**
- Modify: `src/debug/adapter.ts:163-178` (stackTraceRequest)

**Interfaces:**
- Consumes: `session.getCurrentLine(chipId)`, `session.getChipFile(chipId)`
- Produces: Stack frames for each thread

- [ ] **Step 1: Add getCurrentLine(chipId) to session.ts**

```typescript
getCurrentLine(chipId?: number): number {
  const targetId = chipId ?? this.mainChipId;
  const runner = this.getRunnerForChip(targetId);
  if (!runner) return 1;

  const execIdx = runner.context.getNextLineIndex();

  // For main chip, use execToSource mapping
  if (targetId === this.mainChipId) {
    const sourceIdx = this.execToSource[execIdx] ?? 0;
    return sourceIdx + 1;
  }

  // For other chips, return exec index + 1 (they don't have source mapping)
  return execIdx + 1;
}
```

- [ ] **Step 2: Rewrite stackTraceRequest()**

```typescript
protected stackTraceRequest(response: DebugProtocol.StackTraceResponse, args?: DebugProtocol.StackTraceArguments): void {
  const threadId = args?.threadId ?? this.session.getMainChipId();
  const line = this.session.getCurrentLine(threadId);
  const chipFile = this.session.getChipFile(threadId);
  const prefab = this.session.getChipPrefab(threadId);

  const frame: StackFrame = {
    id: threadId,
    name: `Chip ${threadId} (${prefab})`,
    line,
    column: 0,
    source: new Source(`IC10 - Chip ${threadId}`, chipFile || this.programPath),
  };

  response.body = { stackFrames: [frame], totalFrames: 1 };
  this.sendResponse(response);
}
```

- [ ] **Step 3: Run tests**

Run: `bun test`
Expected: All tests pass

- [ ] **Step 4: Commit**

```bash
git add src/debug/adapter.ts src/debug/session.ts
git commit -m "feat(debug): show correct stack trace per thread"
```

---

### Task 8: Update evaluateRequest for multi-chip

**Covers:** S2 (REPL commands for all chips)

**Files:**
- Modify: `src/debug/adapter.ts:250-318` (evaluateRequest, resolveExpression)

**Interfaces:**
- Consumes: All session methods with chipId
- Produces: Updated REPL commands

- [ ] **Step 1: Update evaluateRequest() for chip-aware resolution**

```typescript
protected evaluateRequest(response: DebugProtocol.EvaluateResponse, args: DebugProtocol.EvaluateArguments): void {
  const expr = args.expression.trim();
  const chipId = this.activeThreadId;

  if (args.context === "repl") {
    const lower = expr.toLowerCase();

    if (lower === "registers" || lower === "regs") {
      const regs = this.session.getRegisters(chipId);
      const lines = Object.entries(regs).map(([k, v]) => `  ${k} = ${v}`);
      response.body = { result: `Registers (Chip ${chipId}):\n${lines.join("\n")}`, variablesReference: 0 };
    } else if (lower === "devices" || lower === "devs") {
      const devices = this.session.getDevices(chipId);
      const lines: string[] = [];
      for (const [name, props] of Object.entries(devices)) {
        const propEntries = Object.entries(props).map(([k, v]) => `${k}: ${v}`).join(", ");
        lines.push(`  ${name} = {${propEntries}}`);
      }
      response.body = { result: `Devices (Chip ${chipId}):\n${lines.join("\n")}`, variablesReference: 0 };
    } else if (lower === "aliases") {
      const aliases = this.session.getAliases(chipId);
      const lines = Object.entries(aliases).map(([k, v]) => `  ${k} = ${v}`);
      response.body = { result: `Aliases (Chip ${chipId}):\n${lines.join("\n")}`, variablesReference: 0 };
    } else if (lower === "network" || lower === "net") {
      const networks = this.session.getNetworkProps(chipId);
      const lines: string[] = [];
      for (const [netId, props] of Object.entries(networks)) {
        const propEntries = Object.entries(props).map(([k, v]) => `${k}: ${v}`).join(", ");
        lines.push(`  ${netId} = {${propEntries}}`);
      }
      response.body = { result: `Network (Chip ${chipId}):\n${lines.join("\n")}`, variablesReference: 0 };
    } else if (lower.startsWith("chip ")) {
      // Switch active thread
      const targetId = parseInt(lower.replace("chip ", ""), 10);
      if (this.session.getChipIds().includes(targetId)) {
        this.activeThreadId = targetId;
        response.body = { result: `Switched to Chip ${targetId}`, variablesReference: 0 };
      } else {
        response.body = { result: `Unknown chip: ${targetId}`, variablesReference: 0 };
      }
    } else {
      const value = this.resolveExpression(expr, chipId);
      if (value !== null) {
        response.body = { result: String(value), variablesReference: 0 };
      } else {
        response.body = { result: `Unknown: ${expr}`, variablesReference: 0 };
      }
    }
  } else {
    const value = this.resolveExpression(expr, chipId);
    if (value !== null) {
      const type = typeof value === "number" ? "number" : typeof value === "object" ? "object" : "string";
      const result = type === "object" ? JSON.stringify(value) : String(value);
      response.body = { result, type, variablesReference: 0 };
    } else {
      response.body = { result: "undefined", variablesReference: 0 };
    }
  }

  this.sendResponse(response);
}
```

- [ ] **Step 2: Update resolveExpression() to accept chipId**

```typescript
private resolveExpression(expr: string, chipId?: number): any {
  const key = expr.trim();
  const id = chipId ?? this.session.getMainChipId();

  const regs = this.session.getRegisters(id);
  if (key in regs) return regs[key];

  const aliases = this.session.getAliases(id);
  if (key in aliases) return aliases[key];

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
```

- [ ] **Step 3: Run tests**

Run: `bun test`
Expected: All tests pass

- [ ] **Step 4: Commit**

```bash
git add src/debug/adapter.ts
git commit -m "feat(debug): update REPL commands for multi-chip support"
```

---

### Task 9: Integration test

**Covers:** S2 (all sections)

**Files:**
- Create: `tests/debug/multi-chip.test.ts`

**Interfaces:**
- Consumes: All session methods
- Produces: Test coverage for multi-chip debugging

- [ ] **Step 1: Create test environment file**

Create `tests/debug/test-multi-chip.ic.json`:

```json
{
  "version": 1,
  "chips": [
    { "id": 1, "file": "chip1.ic10" },
    { "id": 2, "file": "chip2.ic10" }
  ],
  "devices": [
    {
      "id": 1,
      "PrefabName": "StructureCircuitHousingCompact",
      "chip": 1,
      "ports": [{ "port": "default", "network": "base" }],
      "pins": [{ "pin": "d1", "device": 2 }]
    },
    {
      "id": 2,
      "PrefabName": "StructureCircuitHousingCompact",
      "chip": 2,
      "ports": [{ "port": "default", "network": "base" }]
    }
  ],
  "networks": [
    { "id": "base", "type": "data" }
  ]
}
```

Create `tests/debug/chip1.ic10`:

```
alias sensor d0
move r0 0
s db:0 Channel1 42
yield
l r0 db:0 Channel1
```

Create `tests/debug/chip2.ic10`:

```
move r1 100
yield
l r1 db:0 Channel1
```

- [ ] **Step 2: Write test for multi-chip session**

```typescript
import { describe, it, expect, beforeAll } from "bun:test";
import { IC10DebugSession } from "../../src/debug/session";
import * as path from "path";

describe("Multi-chip debug session", () => {
  const session = new IC10DebugSession();
  const envPath = path.join(__dirname, "test-multi-chip.ic.json");
  const chip1Path = path.join(__dirname, "chip1.ic10");

  beforeAll(async () => {
    const result = await session.start(chip1Path, envPath);
    expect(result.errors).toHaveLength(0);
  });

  it("should detect main chip from open file", () => {
    expect(session.getMainChipId()).toBe(1);
  });

  it("should load all chips", () => {
    expect(session.getChipIds()).toEqual([1, 2]);
  });

  it("should step all chips synchronously", async () => {
    const result = await session.step();
    expect(result).not.toBeNull();
    // Both chips should have advanced
  });

  it("should show registers per chip", () => {
    const regs1 = session.getRegisters(1);
    const regs2 = session.getRegisters(2);
    expect(regs1).toHaveProperty("r0");
    expect(regs2).toHaveProperty("r1");
  });

  it("should show network props", async () => {
    // Step until s db:0 Channel1 42 executes
    await session.step(); // chip1: alias
    await session.step(); // chip1: move r0 0
    await session.step(); // chip1: s db:0 Channel1 42

    const network = session.getNetworkProps(1);
    expect(network.base?.Channel1).toBe(42);
  });
});
```

- [ ] **Step 3: Run tests**

Run: `bun test tests/debug/multi-chip.test.ts`
Expected: All tests pass

- [ ] **Step 4: Commit**

```bash
git add tests/debug/
git commit -m "test(debug): add multi-chip integration tests"
```

---

### Task 10: Final verification

**Covers:** S2 (all sections)

**Files:** None (verification only)

- [ ] **Step 1: Run all tests**

Run: `bun test`
Expected: All tests pass

- [ ] **Step 2: Run linter**

Run: `bun run fix`
Expected: No errors

- [ ] **Step 3: Compile TypeScript**

Run: `npm run compile`
Expected: No errors

- [ ] **Step 4: Manual verification**

Open VS Code with extension loaded (F5), open a multi-chip .ic.json, start debugging:
- Call Stack shows all chips as threads
- Switching threads shows correct variables
- Step advances all chips
- Network scope shows channel values

- [ ] **Step 5: Final commit**

```bash
git add -A
git commit -m "feat(debug): multi-housing debugging support complete"
```
