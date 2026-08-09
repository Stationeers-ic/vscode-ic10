# AGENTS.md - VS Code IC10 Extension

## Project Overview

VS Code extension for IC10 programming language (Stationeers game). Provides syntax highlighting, linting, debugging, and snippets.

## Quick Start

```bash
bun install
npm run compile
bun test
```

## Essential Commands

| Command | Purpose |
|---------|---------|
| `bun test` | Run all tests |
| `npm run compile` | Compile TypeScript |
| `npm run fix` | Fix lint + format issues (Biome) |
| `npm run generate:grammar` | Regenerate TextMate grammar from @stationeers-ic/ic10 |
| `npm run open` | Open VS Code with extension loaded |

## Architecture

### Path Structure

```
vscode-ic10/
├── src/
│   ├── extension.ts              # Main entry point, activates LSP and debug
│   ├── lsp/
│   │   ├── server.ts             # Language Server (semantic highlighting, diagnostics)
│   │   ├── ic10-analyzer.ts      # IC10 code analyzer using @stationeers-ic/ic10
│   │   └── completion.ts         # Autocompletion provider
│   └── debug/
│       ├── adapter.ts            # Debug Adapter Protocol implementation
│       ├── provider.ts           # Debug configuration provider
│       └── session.ts            # Debug session (simulated)
├── syntaxes/
│   └── ic10.tmLanguage.json      # TextMate grammar (GENERATED)
├── language/
│   └── ic10.json                 # Language configuration
├── snippets/
│   └── ic10.json                 # Code snippets
└── tools/
    └── generate-grammar.js       # Grammar generator script
```

### How It Works

#### 1. Syntax Highlighting (TextMate Grammar)

Grammar is **auto-generated** from `@stationeers-ic/ic10` package data:

```bash
node tools/generate-grammar.js
```

This generates `syntaxes/ic10.tmLanguage.json` with:
- 150 instructions (from `INSTRUCTIONS`)
- 575 constants (from `CONSTS`)
- Registers (`r0-r17`, `sp`, `ra`)
- Devices (`d0-d5`, `db`)
- Properties (from `DEVICES`)
- Comments, strings, numbers

**Do not edit `ic10.tmLanguage.json` manually** - it will be overwritten.

#### 2. Semantic Highlighting (Language Server)

`src/lsp/server.ts` provides semantic tokens for:
- Instructions → `entity.name.function`
- Registers → `variable.parameter`
- Devices → `variable.parameter`
- Aliases → `variable.parameter` (declaration)
- Properties → `keyword.other.property`

**Labels are handled by TextMate grammar** (scope `entity.name.tag.ic10`), not semantic tokens.

#### 3. Linting (Diagnostics)

`src/lsp/ic10-analyzer.ts` uses `@stationeers-ic/ic10` to:
1. Initialize i18n with VS Code locale
2. Validate code via `ValidateIc10Runner.validate()`
3. Run code in sandbox to extract aliases/labels
4. Return errors with line, start position, and length

```typescript
const analysis = await analyzeCode(code, vscodeLocale);
// analysis.errors = [{ line, start, length, message, severity, code }]
```

#### 4. Autocompletion

`src/lsp/completion.ts` provides completions for:
- Instructions (150, from `INSTRUCTIONS`)
- Registers (r0-r17, sp, ra)
- Devices (d0-d5, db)
- Constants (575, from `CONSTS`)

#### 5. i18n Initialization

Before using `@stationeers-ic/ic10`, i18n must be initialized:

```typescript
import { i18n, Languages } from "@stationeers-ic/ic10";

await i18n.init({
  lng: vscodeLocale,  // "ru", "en", etc.
  fallbackLng: "en",
  resources: Languages,
});
```

The locale is captured from VS Code via LSP `initialize` params.

### Key Integration Points

| Component | Source | Purpose |
|-----------|--------|---------|
| `INSTRUCTIONS` | `@stationeers-ic/ic10` | Instruction names and descriptions |
| `CONSTS` | `@stationeers-ic/ic10` | 575 game constants |
| `DEVICES` | `@stationeers-ic/ic10` | Device definitions with logics |
| `ValidateIc10Runner` | `@stationeers-ic/ic10` | Code validation |
| `Ic10Runner` | `@stationeers-ic/ic10` | Code execution in sandbox |
| `i18n` / `Languages` | `@stationeers-ic/ic10` | Localization |

## Code Style

Biome enforces:
- **Indentation**: 2 spaces
- **Quotes**: double
- **Line width**: 120 chars
- `noExplicitAny`: disabled

Run `bun run fix` before committing.

## Testing

```bash
bun test                                    # all tests
bun test tests/extension.test.ts           # specific file
```

Tests cover:
- Package.json validation
- Grammar structure
- Analyzer functionality (aliases, labels, errors)

## CI (GitHub Actions)

Not configured for this extension yet.

## Common Tasks

### Update grammar after @stationeers-ic/ic10 update

```bash
npm run generate:grammar
```

### Add new snippet

Edit `snippets/ic10.json`:

```json
{
  "My Snippet": {
    "prefix": "mysnippet",
    "body": [
      "code line 1",
      "code line 2"
    ],
    "description": "Description"
  }
}
```

### Debug extension

1. Open VS Code in this folder
2. Press F5
3. Opens new VS Code with extension loaded
4. Open `sampleWorkspace/test.ic10`

### Package extension

```bash
npm run package
# Creates vscode-ic10-0.1.0.vsix
```

## Known Issues

- Debug adapter uses simulated execution (not real Ic10Runner)
- Some error messages may not be fully translated

## File Structure

- `out/` - compiled JavaScript (auto-generated, do not edit)
- `syntaxes/ic10.tmLanguage.json` - auto-generated, do not edit manually
- `node_modules/` - dependencies

## Commands Registered

| Command | Description |
|---------|-------------|
| `ic10.validate` | Validate current IC10 file |

## Debug Configurations

| Name | Description |
|------|-------------|
| `Extension Ic10-vscode` | Launch extension host with extension loaded |

## Dependencies

### Runtime
- `@stationeers-ic/ic10` - IC10 emulator and game data
- `vscode-languageclient` / `vscode-languageserver` - LSP implementation
- `vscode-debugadapter` - Debug Adapter Protocol

### Development
- `@biomejs/biome` - Linting and formatting
- `typescript` - Type checking
- `@vscode/vsce` - Extension packaging
