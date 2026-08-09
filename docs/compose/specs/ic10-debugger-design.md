---
feature: ic10-debugger
status: delivered
updated: 2026-08-09
branch: main
commits: dc3760b..0bfb835
---

# IC10 Debugger

## Report

**What was built** — A real IC10 debugger that replaces the skeleton adapter. The debugger uses `Builer` from `@stationeers-ic/ic10` to parse environment files (.ic.json), initialize sandbox execution, and step through IC10 code. Three variable scopes are exposed in VS Code: Registers (r0-r17, sp, ra), Devices (d0-d5 with nested properties), and Aliases. The `launch.json` configuration supports an `environment` field with automatic fallback to same-directory `.ic.json` lookup.

**Verification** — `npm run compile` passes, `bun test` passes 39/39 tests, `bun run fix` clean.

**Journey log**:
- T1 found that `ErrorSeverity` from @stationeers-ic/ic10 uses enum values (not string literals) — used correct enum comparison
- T2 replaced `getStack()` (removed) with `getDevices()` and `getAliases()` for the new scope model
- T3/T4 were independent mechanical changes that ran in parallel with T1/T2
- All tasks compiled and tested clean on first pass

## [S1] Problem

The current debug adapter is a skeleton that steps through lines without executing IC10 code. Users need a real debugger that executes code in the @stationeers-ic/ic10 sandbox, shows live register and device state, and supports breakpoints.

## [S2] Design

### Architecture

The debugger wraps `Builer` from `@stationeers-ic/ic10`, which handles environment parsing, runner creation, and code execution. The DAP adapter translates between VS Code debug protocol and Builer's API.

### Execution Flow

1. User triggers debug launch with `launch.json` config
2. `provider.ts` validates config, resolves `environment` path (config field → same dir as .ic.json fallback)
3. `session.ts` calls `Builer.from(json)` to parse environment
4. `session.ts` calls `builder.init()` for sandbox validation
5. If critical errors → report via `OutputEvent`, terminate debug
6. If `stopOnEntry` → send `StoppedEvent("entry")`
7. Else → run `builder.step()` in loop until breakpoint or finish

### Environment File Discovery

- `launch.json` has optional `environment` field (path to `.ic.json`)
- Default: `${fileDirname}/${fileBasenameNoExtension}.ic.json`
- If no file found → auto-generate minimal environment (single Housing + chip with user's code, no external devices)

### Variable Scopes

Three scopes in the debug panel:

1. **Registers** (variablesReference: 1) — r0-r17, sp, ra values from active runner's chip
2. **Devices** (variablesReference: 2) — d0-d5 (and db) with nested device properties
3. **Aliases** (variablesReference: 3) — alias name → target device/register mapping from chip defines

### Breakpoints

Direct line number mapping from .ic10 file to execution lines. Comments and empty lines are skipped during execution but their line numbers are tracked for breakpoint mapping.

### package.json Changes

Add `environment` field to debugger configuration attributes:

```json
"environment": {
  "type": "string",
  "description": "Path to IC10 environment file (.ic.json)",
  "default": "${fileDirname}/${fileBasenameNoExtension}.ic.json"
}
```

## [S3] Out of Scope

- Label-based breakpoints (future enhancement)
- Watch expressions beyond the 3 scopes
- Network/reagent/slot debugging (too detailed for v1)
- Hot-reload of environment during debug session
- Multiple chip debugging (single chip per session for v1)

## Tasks

- [x] T1: Rewrite `session.ts` to wrap `Builer` — load environment, init, step, get state (covers: S2)
- [x] T2: Rewrite `adapter.ts` DAP protocol — launch, step, breakpoints, scopes, variables (covers: S2; depends: T1)
- [x] T3: Update `provider.ts` — add `environment` config resolution (covers: S2)
- [x] T4: Update `package.json` — add `environment` debug attribute (covers: S2)
- [x] T5: Test the debugger end-to-end with sample workspace (covers: S2; depends: T1-T4)
