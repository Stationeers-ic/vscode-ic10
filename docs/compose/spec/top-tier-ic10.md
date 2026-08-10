---
feature: top-tier-ic10
status: delivered
updated: 2026-08-10
branch: feature/top-tier-ic10
commits: 331e8ec..db96647
---

# Top-Tier IC10 Extension

## Report

**What was built** — Implemented 8 major feature groups transforming the IC10 extension from basic to top-tier: (1) Code Intelligence with Go to Definition, Find All References, Document Symbols, Rename, Formatting, and Code Actions — all registered as new LSP handlers in server.ts with shared symbol resolution in symbols.ts; (2) Context-aware completion that filters suggestions by instruction argument position (labels for jumps, properties for device instructions, registers/devices for alias definitions); (3) Enhanced hover showing definitions for aliases, numeric values for constants, type/range for device properties, and associated aliases for registers; (4) Debug enhancements with conditional breakpoints (expression parser supporting register/alias/device property comparisons) and a full debug console (evaluateRequest with REPL context for register/device/alias dumps and device property dot-notation); (5) Extension settings for linting, formatting, completion, and debug; (6) Status bar with error/warning count; (7) CI/CD via GitHub Actions; (8) 63 passing tests including LSP handler tests and edge cases.

**Verification** — `npm run compile` (0 errors), `npm run lint` (0 errors), `npm run format:check` (0 errors), `bun test` (63 pass, 0 fail, 132 expect calls).

**Journey log**:
- Subagent conflict: debug subagent and settings subagent both modified adapter.ts/session.ts concurrently, causing duplicate evaluateRequest and stale setBreakpoint signatures. Resolved by removing duplicates and verifying compilation.
- File overwrite: completion.ts, hover.ts, server.ts were overwritten by a subagent that read the original versions. Rewrote all three after subagents completed.
- Lint compliance: Biome's `noAssignInExpressions` required converting `while ((match = exec()) !== null)` to `for` loops in symbols.ts.
- The `MarkupContent` type on Diagnostic.message required a helper function `getMessageText()` in code-actions.ts to safely call `.includes()`.

## [S1] Problem
The VS Code IC10 extension has a solid foundation (syntax highlighting, linting, debug, completions) but lacks code intelligence features (navigation, refactoring), context-aware completions, formatting, enhanced hover, CI/CD, comprehensive tests, and configuration options needed to be a top-tier extension.

## [S2] Design

### Tier 1: Code Intelligence (LSP server.ts additions)
All new LSP handlers are registered in `server.ts` and use the existing `analyzeCode()` cache.

**Go to Definition** (`connection.onDefinition`):
- Parse current word at cursor. If it matches an alias name in `analysis.aliases`, return the line of `alias X Y` definition.
- If it matches a label name in `analysis.labels`, return the line of `label:` definition.
- Use `documents.get(uri).getText()` to find definition lines by scanning for `alias <name>` or `<name>:` patterns.

**Find All References** (`connection.onReferences`):
- Scan all lines for occurrences of the symbol (alias or label).
- For aliases: match word boundaries in non-definition lines.
- For labels: match in `j`, `jal`, `jr` arguments and the definition line.
- Return all locations with proper ranges.

**Document Symbols** (`connection.onDocumentSymbol`):
- Extract all `alias`, `define`, and `label` declarations from analysis.
- Return as `DocumentSymbol[]` with proper kinds (Variable for alias, Constant for define, Function for label).
- Group by type via containerName.

**Rename** (`connection.onRenameRequest`):
- Validate new name is a valid identifier.
- Find all references to the symbol.
- Return `WorkspaceEdit` with text edits for all locations.

**Formatting** (`connection.onDocumentFormatting`):
- Normalize indentation to configured style (tab/space).
- Remove trailing whitespace.
- Ensure single blank line between label blocks.
- Preserve comments and their alignment.

**Code Actions** (`connection.onCodeAction`):
- "Did you mean?" suggestions using Levenshtein distance for misspelled instructions/aliases.
- "Create alias" when undefined symbol is used.
- Diagnostic-based quick fixes.

### Tier 2: Enhanced Completion (completion.ts rewrite)
**Context-aware completions**:
- Track instruction context: after `l`/`s` → device properties; after `alias` → registers/devices; after `j`/`jal` → labels.
- Parse line prefix to determine argument position and expected type.
- Return filtered completion list based on context.

**Device property completion**:
- When instruction is `l` or `s` and second arg is a device alias, resolve device type from DEVICES data.
- Return matching properties for that device type.

### Tier 3: Enhanced Hover (hover.ts extension)
- **Alias hover**: Show `alias Sensor d0` with device type if known.
- **Constant hover**: Show `HASH("Name")` → numeric value from CONSTS.
- **Property hover**: Show property type, description, value range from DEVICES.
- **Register hover**: Show alias if defined, otherwise "Register N".

### Tier 4: Extension Configuration (package.json + settings)
- Add `contributes.configuration` with settings for linting, formatting, completion, debug.
- Read settings in server.ts via `connection.workspace.getConfiguration()`.
- Settings: `ic10.linting.enabled`, `ic10.formatting.indentStyle`, `ic10.formatting.indentSize`, `ic10.completion.snippets`, `ic10.debug.stopOnEntry`.

### Tier 5: CI/CD (.github/workflows/ci.yml)
- GitHub Actions workflow: lint → format check → compile → test → package.
- Triggered on push/PR to main.

### Tier 6: Comprehensive Tests
- LSP handler tests (completion, hover, definition, symbols, formatting).
- Edge case tests (empty file, comments-only, long files).
- Debug adapter tests (session lifecycle, breakpoints, stepping).

### Tier 7: Debug Enhancements
- **Conditional breakpoints**: Set `supportsConditionalBreakpoints: true`, evaluate condition in `setBreakPointsRequest`.
- **Debug console**: Support `evaluateRequest` for register/alias inspection.

### Tier 8: Status Bar & Commands
- Status bar item showing "IC10" + error count when .ic10 file is active.
- Additional commands: Validate All, Toggle Linting.

### Tier 9: Documentation
- Enhanced README with features, badges, screenshots placeholder.
- CHANGELOG.md.

## [S3] Out of Scope
- Multi-file cross-reference navigation (requires workspace-wide analysis infrastructure).
- Inline Values (debug) — requires complex editor decoration API.
- Wiki/Docs site — separate project.
- Watch Expressions — requires expression parser not present in emulator.
- Code Lens — requires document symbol + reference count infrastructure.
- Network topology visualization — debug UI extension.
- Marketplace icon redesign — design task.
- GitHub issue templates — repository management.

## Tasks

### Tier 1: Code Intelligence
- [x] T1: Document Symbols — `connection.onDocumentSymbol` in server.ts returning alias/define/label symbols. Acceptance: Outline panel shows all symbols grouped by type. (covers: S2)
- [x] T2: Go to Definition — `connection.onDefinition` in server.ts for alias and label navigation. Acceptance: Ctrl+click on alias/label jumps to definition. (covers: S2)
- [x] T3: Find All References — `connection.onReferences` in server.ts. Acceptance: Shift+F12 shows all usages of alias/label. (covers: S2; depends: T2)
- [x] T4: Rename Symbol — `connection.onRenameRequest` in server.ts. Acceptance: F2 on alias/label renames all occurrences. (covers: S2; depends: T3)
- [x] T5: Formatting — `connection.onDocumentFormatting` in server.ts. Acceptance: Shift+Alt+F normalizes indentation and removes trailing whitespace. (covers: S2)
- [x] T6: Code Actions — `connection.onCodeAction` for "Did you mean?" and "Create alias" quick fixes. Acceptance: Light bulb shows suggestions on errors. (covers: S2)

### Tier 2: Enhanced Completion
- [x] T7: Context-aware Completion — rewrite completion.ts with line-context parsing. Acceptance: after `j` only labels shown, after `alias` only registers/devices. (covers: S2)
- [x] T8: Device Property Completion — resolve device type from alias and show matching properties. Acceptance: after `s Sensor ` properties of Sensor's device type shown. (covers: S2; depends: T7)

### Tier 3: Enhanced Hover
- [x] T9: Hover for aliases/constants/properties/registers — extend hover.ts. Acceptance: hover on alias shows definition, on constant shows value, on property shows type/description. (covers: S2)

### Tier 4: Configuration
- [x] T10: Extension Settings — add contributes.configuration to package.json and wire to server.ts. Acceptance: settings visible in VS Code preferences. (covers: S2)

### Tier 5: CI/CD
- [x] T11: GitHub Actions CI — create .github/workflows/ci.yml. Acceptance: lint, format, compile, test, package all run. (covers: S2)

### Tier 6: Tests
- [x] T12: LSP Handler Tests — tests for completion, hover, definition, symbols, formatting. Acceptance: all tests pass. (covers: S2)
- [x] T13: Edge Case Tests — empty file, comments-only, unicode, long files. Acceptance: all edge cases handled without crashes. (covers: S2)

### Tier 7: Debug
- [x] T14: Conditional Breakpoints — enable in adapter.ts, evaluate conditions. Acceptance: breakpoint only fires when condition is true. (covers: S2)
- [x] T15: Debug Console — implement evaluateRequest in adapter.ts. Acceptance: typing `r0` in debug console shows register value. (covers: S2)

### Tier 8: Status Bar & Commands
- [x] T16: Status Bar — show IC10 + error count in status bar. Acceptance: status bar shows info when .ic10 file is open. (covers: S2)
- [x] T17: Additional Commands — Validate All Files, Toggle Linting. Acceptance: commands available in command palette. (covers: S2)

### Tier 9: Documentation
- [x] T18: Enhanced README — features, installation, badges. Acceptance: README covers all major features. (covers: S2)
- [x] T19: CHANGELOG.md — initial changelog. Acceptance: CHANGELOG exists with current version entry. (covers: S2)
