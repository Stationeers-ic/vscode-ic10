---
feature: multi-housing-debugger
status: delivered
updated: 2026-08-10
branch: main
commits: 30f089d..3b966ad
---

# Multi-Housing Debug Support

## Report

**What was built** — Multi-housing debugging support for the IC10 VS Code extension. The debugger now loads all chips from the environment file, detects the main chip by matching the open editor file, and presents each chip as a separate thread in the Call Stack. All chips step synchronously, and each thread exposes its own Registers, Devices, Aliases, and Network scopes. Network scope shows data channel props (e.g., `base.Channel1 = 1`) enabling users to observe inter-chip communication.

**Verification** — 96 tests pass, Biome lint clean, TypeScript compiles without errors. Integration tests cover chip detection, synchronized stepping, per-chip variable isolation, and network state extraction.

**Journey log** — (1) The `@stationeers-ic/ic10` runner's `step()` returns `true` even for `yield`, so `anyHasMore` tracking correctly keeps the session alive when some chips yield while others run. (2) `EnvSchema.devices` is a union type requiring `as any` casts for housing-specific fields (`chip`, `pins`) — consistent with existing session.ts patterns. (3) Non-main chips don't have source line mapping (only main chip gets `execToSource`), so they fall back to raw exec index + 1.

## [S1] Problem

The current debugger only loads `chips[0]` from the environment file and uses only `runners[0]` for all operations. Parallel execution of multiple Housings is not supported. Users cannot see variables of other chips, their state, or network interactions between them. This prevents debugging realistic Stationeers setups where multiple IC10 chips communicate via data networks.

## [S2] Design

### Main chip detection

- On debug launch, find the chip in `env.chips` whose `file` field matches the currently open `.ic10` file in the editor
- If no match found, fall back to `chips[0]` with a warning output
- The `.ic.json` path is derived automatically (same directory, matching basename)

### Threads in Call Stack

- Each chip = separate thread (thread id = chip id)
- Main chip appears first with its filename as display name
- Other chips appear as "Chip {id} ({PrefabName})"
- Switching between threads shows their current stack and variables
- Threads are created during `start()` for all chips in the environment

### Synchronized stepping

- On step/continue of the main chip, ALL other chips also step
- Breakpoint hit in ANY chip stops ALL chips
- Each chip can finish independently — when all finish, debug session terminates
- `yield` instruction in a chip pauses only that chip until next global step

### Variable scopes per thread

Each thread (chip) exposes these scopes:

- **Registers** — r0-r17, sp, ra values for this chip
- **Devices** — devices connected to this housing (db, d0-d5) with their properties
- **Aliases** — alias definitions for this chip (name → target)
- **Network** — network props visible to this chip's networks

### Network scope

- Separate scope "Network" in Variables panel
- Shows props for each network the chip is connected to
- Format: `{networkId}.{propName} = value` (e.g., `base.Channel1 = 1`)
- Updated after every step

### Error handling

- Errors from all runners are collected and deduplicated
- Errors are tagged with chip id for attribution
- Critical errors in any chip halt that chip but not others (unless it's the main chip)

## [S3] Out of Scope

- Remote debugging / cross-machine debugging
- Watch expressions for network variables
- Conditional breakpoints on network values
- Per-chip breakpoint management (all breakpoints apply to all chips)

## Tasks

- [x] T1: Modify `IC10DebugSession.start()` to load ALL chips from env, detect main chip by matching open file — acceptance: all chips initialized, main chip identified by file match (covers: S2)
- [x] T2: Add thread support to `IC10DebugAdapter` — each chip gets its own thread id, threadsRequest returns all chips — acceptance: Call Stack shows all chips with names (covers: S2)
- [x] T3: Implement synchronized stepping — `step()` and `continue()` advance ALL runners, not just runners[0] — acceptance: all chips advance together on step (covers: S2)
- [x] T4: Add Network scope to variables — read network props from builder.toData(), display per-chip visible networks — acceptance: Network scope shows channel values (covers: S2)
- [x] T5: Update getRegisters/getDevices/getAliases to accept thread/chip id — acceptance: switching thread shows correct variables for that chip (covers: S2)
- [x] T6: Update breakpoints to work across all chips — acceptance: breakpoint in any file stops all chips (covers: S2)
