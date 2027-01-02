# Changelog

## [Unreleased]

### Added

- Added `IC10: Show Guide` to the editor right-click context menu for `.ic10`, `.ic`, `.icx`, and `.ic.json` files
- Added per-property pinning in Device Properties → Props into a **Pinned** section and populated-above-unset sorting, persisted in `meta.editor.pinnedProps` (unknown `meta.editor` keys now also survive editor round-trips); explicitly setting an unset property to `0` now saves it
- Added pin alias names (`d0`–`d5`) from the chip's `.ic10` source in Device Properties → Pins, updating live from open chip editors without dirtying the environment file
- Debugger now shows the 0-based game/IC10 line index alongside the 1-based VS Code position (`(IC10 line N)`), LSP diagnostics include `[IC10 line N]`, and IcX runtime errors are mapped to the `.icx` source location

### Changed

- Extension no longer activates on `onStartupFinished` and starts the IC10 and IcX language clients lazily only when a matching document is open; vscode-icons configuration command is always listed in non-web command palette and warns at runtime if `vscode-icons` is absent
- Minified extension and LSP bundles (extension bundle ~2.33 MB, IC10 LSP ~1.64 MB) and moved the webview source map out of inline base64 into an external `.map` excluded from VSIX; `vscode:prepublish` and local builds keep working without inline webview maps
- Renamed/highlighted labels share `entity.name.tag.ic10`, register and device aliases both use `variable.other.ic10`, and the Guide documents 0-based game vs 1-based VS Code line numbering, `yield`/`sleep` debugging, `ReferenceId`, pinned properties, and pin aliases
- Requires `@stationeers-ic/ic10` `0.5.3` and `@stationeers-ic/icx` `0.4.4` for the full shared completion, emulator `ReferenceId`/lexer, and LSP robustness behavior (published dependency bump and lockfiles to be refreshed once those npm versions are released)

### Fixed

- IC10 analyzer no longer executes user code in real context (`sleep` loops no longer block linting for real seconds/minutes), debounces and version-guards validation and `publishDiagnostics`, keeps last-good symbols available while typing, bounds per-URI caches and clears caches/diagnostics on close
- `ic10.linting.enabled` and `ic10.linting.severity` settings now actually control validation and diagnostic filtering; toggling linting off immediately clears all IC10 markers and warnings output; zero-length errors render as valid full-line diagnostics in Problems instead of append-only Output lines
- Emulator lexer quote-aware inline comment splitting (`yield # ...`, `hcf # ...`, `HASH("#")`) no longer produces false argument-count or value lint errors
- Document symbols are computed from current text with `selectionRange` guaranteed inside `range`, with a client middleware sanitizer in both IC10 and IcX clients, fixing `selectionRange must be contained in fullRange`
- F2 rename and references are case-sensitive and operand-role aware: they honor symbol kinds and never rename inside `LogicType.X`, comments, or string literals; added `prepareRename` so F2 only starts on renameable symbol tokens
- Fixed operand argument-calculator extraction in shared IcX IC10 completions (`l`, `beq`, `ls` no longer fall back to a generic ~1000-item list), separated `logicSlot` completions to `LogicSlotType` slot keys, and expanded batch/reagent mode lists
- Fixed semantic tokens dropping all code tokens on lines with inline `#` comments, lowercasing case-sensitive alias/define names, omitting label tokens, and misclassifying properties outside logic positions
- Hardened IcX parser/analyzer and IcX LSP against crashes on incomplete `const`/`remote` syntax, cached rejected promises, unhandled rejections, per-keystroke undebounced compiles, and full recompiles of all open documents on unrelated watched-file events
- `lbn`/`l` `ReferenceId` reads now default to `device.id` without polluting serialized `props` (explicit overrides still apply)
- Fixed self-target jump fall-through (`j 0`, `beq r0 r0 0`), negative `jr` off-by-one, persistent mutation of instruction argument text during alias substitution, clobbered explicit error line numbers, and false `jump limit exceeded` on long linearly validated files in the emulator
- Debugger `Continue` now stops at `yield` tick boundaries instead of running through them to program end, runs `sleep` as simulated non-blocking time so Pause responds immediately, yields to DAP I/O by elapsed time and serializes environment only on return, and pauses with visible Debug Console errors on runtime/jump-limit errors instead of silently terminating and disposing state
- IcX debugging F10/F11/Shift+F11 step by source semantics (F10 over a function call goes to the next IcX line), and end-of-program/unmapped lines no longer snap source highlight back to line 1
- DAP launch/step/continue responses are sent before `TerminatedEvent`, and IcX synthesized end jumps carry a narrow end-of-program source span instead of the housing start

## [3.3.3] - 2027-01-02

### Added

- IcX `batch` targets now accept named `(prefab, name)` pair constants such as `const DEV = ("StructureFurnace", "Furnace")` as well as single prefab hash constants for group access (IcX issue #1)

### Changed

- Bundled IcX compiler optimizes `isConnected(device)` in branch conditions to a single `bdns`/`bdse` instruction instead of `sdse` plus `beqz`/`bnez` (IcX issue #2)
- Updated `@stationeers-ic/ic10` to `0.5.2` and `@stationeers-ic/icx` to `0.4.3`

### Fixed

- Emulator fixes for batch reads with no matching devices (`Average` → `NaN`, `Maximum` → `-Infinity`, `Sum`/`Minimum`/`Count` → `0`), `ninf` evaluating to `-Infinity` instead of `+Infinity`, and `ra` return address pointing to the next line after `jal` / branch-and-link instructions (ic10 issue #26)
- Emulator device hash validation now accepts prefabs with dynamic logic such as Logic Mirror (`StructureLogicMirror`, hash `2096189278`) and Logic Transmitter, fixing false `Invalid argument must be valid device Hash` reports when targeting a Logic Mirror (issue #5)

## [3.3.2] - 2027-01-02

### Added

- Feature screenshots in `README.md` covering installation, IC10 editing/linting/debugging, the visual environment editor, Plugin Store, IcX editing and debugging, the built-in guide, and settings, with bundled images under `images/screenshots/`

### Changed

- Updated `@stationeers-ic/ic10` to `0.5.1` and `@stationeers-ic/icx` to `0.4.2`

### Fixed

- Fixed `Count` batch read mode returning 0 in debugging and emulation (`lb`, `lbn`, `lbs`, `lbns`)
- Allowed register aliases and defines in enum operands, and verified passing dynamic IcX batch modes as `LogicBatchMethod.*` constants, variables, registers, numeric expressions, and defines

## [3.3.1] - 2026-12-27

### Added

- Source-code navigation from chips, housing nodes and assignments, programmable-chip slots, device lists, and attached plugins in the visual environment editor, preferring an adjacent IcX source for IC10 programs
- Fractional Reagent Mix composition through environment slots and the sandboxed item API, plus six initial game-behavior catalog plugins

### Changed

- Updated `@stationeers-ic/ic10` to 0.5.0 for item reagent composition

## [3.3.0] - 2026-12-27

### Added

- Plugin Store in the visual environment editor with official and custom HTTPS repositories, search, device recommendations, SHA-256-verified downloads, explicit updates, and one-click device attachment
- Sandboxed device plugins in a worker VM with forbidden filesystem, network, process, module-loading, timer, and dynamic-code capabilities, validated device commands, command limits, and execution/memory limits
- Comprehensive English and Russian Plugin Development guide in a dedicated top-level Guide tab, with metadata, safe device API, timer and slot-processing examples, local testing, security limits, troubleshooting, and catalog publication
- VS Code User settings for plugin repositories and a shared download directory (`ic10.plugins.downloadDirectory`, default `~/.ic10/plugins`), including cross-project absolute plugin references
- Edit initial values for network channels `Channel0`–`Channel7` in the visual environment editor, persisted through `networks[].props`
- Per-device project `.cjs` behavior plugins with asynchronous debugger ticks, independent factory state, slot/item helpers, Workspace Trust enforcement, and lifecycle cleanup
- Ordered Plugins tab in the visual environment editor, JSON schema support, localized guide documentation, and an Activate timeout sample workspace
- IcX network channel access, device discovery, channel/device checks, and Boolean device/number predicates
- TextMate highlighting, network/device snippets, and English/Russian guide examples for the IcX network API

### Changed

- Updated `@stationeers-ic/ic10` to 0.4.0 for device plugin bindings and public behavior contracts
- Updated `@stationeers-ic/icx` to 0.4.1 for network operations, discovery, built-in checks, and localized hover/completion

### Fixed

- Keep the visual environment editor sidebar and collapse handle aligned when selecting a device or network
- The compile and prepublish pipelines now generate the built-in guide, so opening it works after cleaning `out/` or launching a fresh extension-development workspace
- Restored the sample IcX environment's connected Furnace, housing pin, and power network required by the integration scenarios

## [3.2.2] - 2026-12-21

### Fixed

- The debugger Devices scope now includes named devices reachable through the chip's networks, exposing current property values after batch reads and writes such as `sbn`

## [3.2.1] - 2026-12-20

### Changed

- Updated the sample workspace to demonstrate `housing Main loop` and its optimized IC10 output

### Fixed

- Register the IcX housing resource sidebar as a webview so VS Code uses its registered provider

## [3.2.0] - 2026-12-20

### Added

- The guide opens automatically after installing or updating the extension
- Full English and Russian IC10 language specifications in a dedicated guide tab
- A versioned changelog guide tab generated from this file
- IcX compilation results now expose per-housing line, register, and stack usage through `memUsage` and the new `IcX` object API
- IcX Activity Bar sidebar with per-housing line, register, and stack progress bars, colored by remaining capacity
- IcX `housing Name loop` syntax, with shorter optimized IC10 control flow, expressions, and array initialization

### Changed

- Standardized the sample workspace on `Main.icx`, `Main.ic10`, `Main.ic.json`, and `Main.m.json` to avoid case-only filename collisions on Linux
- Updated `@stationeers-ic/icx` to 0.3.0 for `housing Name loop` and optimized IC10 generation
- Recommend deleting obsolete IC10 `.vscode/launch.json` configurations and log the recommendation to `IC10 Warnings` on every debug launch
- Removed IC10 `launch.json` configuration snippets; press F5 in a source or environment file instead

### Fixed

- IcX debugging executes the selected generated IC10 program when the environment references a stale chip file, fixing incorrect debug values and repeated console events
- IcX compile-time constants now show their values in debugger hovers, watches, and the Defines scope
- IcX breakpoints received before chip initialization are preserved, and updating another source no longer clears them
- F5 now provides a dynamic IC10 launch configuration when no `launch.json` exists

## [3.1.11] - 2026-12-19

### Added

- IcX batch device reads and writes, named-device selection, snippets, environment-aware completion, diagnostics, and guide examples
- Quick fixes for missing `LogicType.` prefixes and close typos in logic names, aliases, batch modes, and `debug`/`batch` methods
- Distinct TextMate and semantic highlighting for `HASH`/`STR` builtins and their string arguments
- Shared semantic token fallback scopes for IC10 and IcX registers, devices, aliases, constants, functions, and builtins

### Changed

- IcX debug statements now use `debug.log`, `debug.warn`, and `debug.error`; snippets, samples, and the guide reflect the new names
- Multiple IcX output directives can be combined in one `use` statement
- Updated `@stationeers-ic/ic10` to 0.3.17 and `@stationeers-ic/icx` to 0.1.8

### Fixed

- Load the bundled IcX language server from the published package layout

## [3.1.10] - 2026-12-19

### Changed

- Updated `@stationeers-ic/ic10` to 0.3.16 and `@stationeers-ic/icx` to 0.1.7
- Replaced Biome with Bun linting, formatting, and type checking

## [3.1.9] - 2026-12-18

### Changed

- Updated `@stationeers-ic/ic10` to 0.3.15 and `@stationeers-ic/icx` to 0.1.6
- Updated the device catalog, environment schema, constants, instruction metadata, and translations from the latest Stationeers assets

## [3.1.8] - 2026-12-16

### Changed

- Updated `@stationeers-ic/ic10` to 0.3.14 and `@stationeers-ic/icx` to 0.1.5
- Guide describes theme-dependent semantic colors and formats the Ctrl+, shortcut as keyboard input

### Fixed

- Device search receives keyboard focus as soon as the visual editor catalog opens
- Chip file-only edits are compared by chip ID and persist for second and subsequent chips
- Unchanged device property input no longer adds entries to the environment or triggers autosave
- Deleting a network and disconnecting a port clean up invalid housing pins instead of failing during environment rebuilding
- Initial device properties, registers, stack contents, and reagents survive emulator initialization, including Filtration and Air Conditioner values
- Argument-count errors starting at column zero appear in Problems, and debugger errors include 1-based source locations
- Register aliases, device aliases, and defined constants use distinct semantic token types with TextMate fallback scopes

## [3.1.7] - 2026-12-15

### Added

- IcX user-defined functions with parameters, return values, local variables, nested calls, and recursion diagnostics
- Compile-time `const` declarations and `use defines`, including syntax highlighting, snippets, language-server support, and documentation
- IcX Debug Console output through `console.log`, `console.warn`, and `console.error`, with source locations, expressions, arrays, shared values, device values, and loop execution
- Expanded English and Russian IcX specification with declaration grouping, functions, constants, console output, and complete examples

### Changed

- Updated `@stationeers-ic/ic10` to 0.3.13 and `@stationeers-ic/icx` to 0.1.4
- IcX formatting now groups top-level `use`, `const`, and `var` declarations while preserving their order and attached comments

### Fixed

- IcX debugging executes the generated IC10 program while preserving original-source breakpoints, stack frames, and variable evaluation

## [3.1.6] - 2026-12-13

### Changed

- Switched the bundled IcX compiler and language server to the published `@stationeers-ic/icx` 0.1.3 npm package
- IcX imports now use the public package entry point and compiled `dist` artifacts, removing the sibling-repository requirement
- Updated `@stationeers-ic/ic10` to 0.3.12

### Fixed

- IcX compilation and IC10 validation work on Node.js 20 without Iterator Helpers

## [3.1.5] - 2026-12-13

### Added

- IcX language support with syntax highlighting, snippets, localized diagnostics, completion, hover, semantic tokens, formatting, and compile-on-save
- IcX debugging with generated source maps, original-source breakpoints, stack frames, and multi-housing launch selection
- Environment-aware IcX device validation, shared-memory variables, and arrays through the bundled IcX compiler
- IC10/IcX file icon themes and optional `vscode-icons` integration
- English and Russian IcX guide sections, settings documentation, and feature badges

### Changed

- Updated `@stationeers-ic/ic10` to 0.3.11 and bundled IcX to 0.1.1
- Raw IC10 completion and hover are shared with the IcX language server and support English and Russian

### Fixed

- `define` accepts zero through the updated IC10 emulator

## [3.1.4] - 2026-12-13

### Added

- Liquid Pipe Analyzer and Cable Analyzer overlay connections, with regression fixtures for all analyzer types
- Typed network creation, editable device names, persistent device catalog filters, and visual editor opening after environment generation
- Register alias labels, alias values in debugger hovers, and instruction documentation during debug hovers
- Workspace `.ic`/`.ic10` file pickers in Assigned chip, chip slots, and chip file fields
- Isolated issue #1 test workspace covering Filtration, legacy metadata, analyzers, sleep, and launching without `launch.json`

### Fixed

- Filtration chips use the Programmable Chip slot declared by the device; legacy IC entries no longer appear as Gas Filters
- Chips in pipe-only Filtration environments execute without requiring a data network
- `sleep` converts seconds to milliseconds exactly once
- Missing runners and step exceptions produce visible diagnostics and terminate instead of leaving the debugger silently running
- Missing chip paths resolve through a unique workspace filename match; ambiguous matches are reported instead of selected arbitrarily
- Continue responds immediately, yields to the event loop, and supports Pause/Stop on infinite programs
- F5 from text or visual `.ic.json` starts the first chip without requiring `launch.json`
- Graph click-to-connect is disabled; drag connections remain available
- Deleting an edge removes only that edge, and multi-device deletion is persisted atomically instead of nodes reappearing
- Sequential device placement is deterministic and non-overlapping, and new devices are revealed in the viewport
- Save/Undo document synchronization no longer reloads stale editor metadata or triggers a save after an external Undo
- Save operations are isolated per document and reject stale document versions instead of overwriting newer edits

### Changed

- Updated `@stationeers-ic/ic10` to 0.3.10

## [3.1.3] - 2026-12-12

### Added

- Pipe Analyzer overlay connections to pipe networks, persisted in environment files
- Chip assignment for Housing and Filtration devices, editable chip paths, and slot item editing
- Initial editing of read-only device and gas properties with property filtering
- Launching the first chip from an active text or visual `.ic.json` editor, including `${file}` in `launch.json`

### Fixed

- Complete debug configurations are now generated when no `launch.json` exists
- Network connections use the exact selected ports and persist their actual topology; edge deletion, port disconnection, and network deletion are separate operations
- Removing devices cleans up dependent pins and connections; environment load/save errors are visible
- Switching between JSON and visual editors works through both the toolbar command and the built-in VS Code dropdown
- Extension/LSP compilation preserves previously built webview and guide assets

### Changed

- Updated `@stationeers-ic/ic10` to 0.3.9

## [3.1.2] - 2026-12-12

### Fixed

- Start debugging the active `.ic10` or `.ic` file without requiring a `launch.json`
- Synchronize debugger launch and configuration to prevent sessions hanging in the running state
- Report missing chip files with their resolved paths instead of a schema validation error
- Resolve `.ic` environment files correctly and honor the `stopOnEntry` setting

### Changed

- Updated `@stationeers-ic/ic10` to 0.3.8

## [3.1.1] - 2026-08-15

### Fixed

- Fixed node disconnection order — edges now disconnect correctly without causing visual glitches

### Changed

- Updated game entity data (devices, connections, properties)

### Added

- Support for new IC10 instructions: `clamp`, `rol`, `ror`, `sgn`

## [3.1.0] - 2026-08-10

### Added

- **Hover documentation** — hover over any IC10 instruction to see its description, syntax, and argument types
- **Configurable linting** — enable/disable linting and set severity level via `ic10.linting.enabled` and `ic10.linting.severity` settings
- **Configurable formatting** — choose indentation style (tab/space) and size via `ic10.formatting.indentStyle` and `ic10.formatting.indentSize` settings
- **Context-aware completion** — autocompletion adapts to context; toggleable via `ic10.completion.contextAware` setting
- **Debug stop-on-entry setting** — configure via `ic10.debug.stopOnEntry` to control initial debugger behavior
- **Validate All Files command** — `ic10.validateAll` to validate every IC10 file in the workspace
- **Toggle Linting command** — `ic10.toggleLinting` to quickly enable or disable linting from the command palette
- **Environment file generation** — `ic10.generateEnvironment` command creates `.ic.json` scaffold from any `.ic10`/`.ic` file
- **JSON schema validation** — `.ic.json` files are validated against a schema derived from `@stationeers-ic/ic10`

### Changed

- Extension settings are now grouped under "IC10" in VS Code settings UI
- Minimum VS Code version remains ^1.125.0

## [3.0.0] - 2026-08-10

### Added

- **Syntax highlighting** — full TextMate grammar covering 150+ instructions, 575 constants, registers, devices, and properties
- **Semantic highlighting** — language-server-driven tokens for instructions, registers, devices, aliases, labels, properties, and constants
- **Linting** — real-time diagnostics powered by `@stationeers-ic/ic10` sandbox validation with i18n support
- **Autocompletion** — completions for instructions, registers (r0–r17, sp, ra), devices (d0–d5, db), and all game constants
- **Debugging** — full Debug Adapter Protocol implementation with breakpoints, step-through execution, and variable inspection using real context
- **Snippets** — 11 built-in snippets for common IC10 patterns (loop, device, set, hash, compare, etc.)
- **Language configuration** — bracket matching, comment toggling, and auto-closing pairs for IC10
- **Environment files** — `.ic.json` format for defining chip/device/network topologies used by the debugger
- **Commands** — `ic10.validate` for file validation and `ic10.generateEnvironment` for scaffold creation
- Initial release of IC10 Language Support for VS Code
