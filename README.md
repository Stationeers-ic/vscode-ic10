# IC10 Language Support for VS Code

[![CI](https://github.com/Traineratwot/vscode-ic10/actions/workflows/ci.yml/badge.svg)](https://github.com/Traineratwot/vscode-ic10/actions/workflows/ci.yml)
[![Version](https://img.shields.io/visual-studio-marketplace/v/Traineratwot.stationeers-ic10)](https://marketplace.visualstudio.com/items?itemName=Traineratwot.stationeers-ic10)
[![Installs](https://img.shields.io/visual-studio-marketplace/i/Traineratwot.stationeers-ic10)](https://marketplace.visualstudio.com/items?itemName=Traineratwot.stationeers-ic10)
[![License](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

Full IDE support for the **IC10 programming language** used in [Stationeers](https://store.steampowered.com/app/544550/Stationeers/). Write, lint, and debug your IC10 programs directly in VS Code.

---

## Features

| Feature | Description |
|---------|-------------|
| **Syntax Highlighting** | TextMate grammar covering 150+ instructions, 575 constants, registers, devices, and properties |
| **Semantic Highlighting** | Language-server-driven token colors for instructions, registers, devices, aliases, labels, and constants |
| **Linting** | Real-time error diagnostics with i18n support, configurable severity |
| **Autocompletion** | Context-aware completions for instructions, registers, devices, and game constants |
| **Hover Documentation** | Hover over any instruction to see description, syntax, and argument types |
| **Debugging** | Full DAP support — breakpoints, step-through, variable inspection in real context |
| **Snippets** | 11 built-in snippets for common IC10 patterns |
| **Environment Files** | `.ic.json` schema for defining chip/device/network topologies with JSON validation |

---

## Installation

1. Open VS Code
2. Go to **Extensions** (`Ctrl+Shift+X`)
3. Search for **Stationeers ic10**
4. Click **Install**

Or install from the [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=Traineratwot.stationeers-ic10).

---

## Quick Start

1. Open or create a `.ic10` file
2. Start typing — syntax highlighting and autocompletion activate automatically
3. Create an environment file (`.ic.json`) for debugging:
   - Click the file-add icon in the editor title bar, or
   - Run **IC10: Generate Environment** from the command palette (`Ctrl+Shift+P`)
4. Press `F5` to start debugging

---

## Configuration

All settings are available under **IC10** in VS Code Settings (`Ctrl+,`).

| Setting | Type | Default | Description |
|---------|------|---------|-------------|
| `ic10.linting.enabled` | boolean | `true` | Enable or disable IC10 linting |
| `ic10.linting.severity` | string | `error` | Diagnostic severity: `error`, `warning`, `information`, `hint` |
| `ic10.formatting.indentStyle` | string | `tab` | Indentation style: `tab` or `space` |
| `ic10.formatting.indentSize` | number | `4` | Number of spaces per indent level (when using space) |
| `ic10.completion.contextAware` | boolean | `true` | Enable context-aware autocompletion |
| `ic10.debug.stopOnEntry` | boolean | `true` | Stop at the first line when debugging |

---

## Commands

Open the command palette with `Ctrl+Shift+P`:

| Command | Description |
|---------|-------------|
| **IC10: Validate File** | Validate the current IC10 file |
| **IC10: Validate All Files** | Validate every IC10 file in the workspace |
| **IC10: Toggle Linting** | Quickly enable or disable linting |
| **IC10: Generate Environment** | Create a `.ic.json` scaffold from the current `.ic10`/`.ic` file |

---

## Debugging

### Setup

1. Create a `.ic.json` environment file that defines your chip, devices, and networks (use **Generate Environment** command)
2. Ensure the `file` field in the environment points to your `.ic10` source file

### Launch Configuration

Add to `.vscode/launch.json`:

```json
{
  "type": "ic10",
  "request": "launch",
  "program": "${file}",
  "environment": "${fileDirname}/${fileBasenameNoExtension}.ic.json",
  "name": "Debug IC10"
}
```

### Debug Features

- **Breakpoints** — click the editor gutter to set breakpoints
- **Step-through** — use `F10` (step over) and `F11` (step into)
- **Variable inspection** — view registers (r0–r17), stack, and device properties in the Variables panel
- **Real context execution** — errors from actual device interactions are reported during debugging

### Environment File Format

```json
{
  "version": 1,
  "chips": [
    { "id": 1, "file": "program.ic10" }
  ],
  "devices": [
    {
      "id": 1,
      "PrefabName": "StructureCircuitHousingCompact",
      "chip": 1,
      "ports": [{ "port": "default", "network": "base" }]
    }
  ],
  "networks": [
    { "id": "base", "type": "data" }
  ]
}
```

---

## Snippets

Type the prefix and press `Tab`:

| Prefix | Description |
|--------|-------------|
| `loop` | Main loop template with yield |
| `device` | Device setup with alias and load |
| `set` | Set a device property |
| `hash` | Hash a string value |
| `compare` | Compare and store result |
| `math` | Math operation template |
| `ifeq` / `ifne` | Conditional branching |
| `const` | Define a constant |
| `alias` | Create a register alias |
| `sleep` | Sleep for N seconds |
| `batch` | Batch load by device hash |

---

## Development

```bash
# Install dependencies
bun install

# Compile TypeScript
npm run compile

# Watch mode (recompile on save)
npm run watch

# Run tests
bun test

# Lint
bun run lint

# Format check
bun run format:check

# Fix lint + format issues
bun run fix

# Regenerate TextMate grammar
npm run generate:grammar

# Regenerate JSON schema
npm run generate:schema

# Package extension (.vsix)
npm run package

# Launch extension host for testing
npm run open
```

---

## Requirements

- **VS Code** 1.85.0 or newer
- **Bun** (for development and testing)
- **Node.js** 18+ (for compilation)

---

## Related

- [`@stationeers-ic/ic10`](https://github.com/Stationeers-IC/ic10) — IC10 emulator and game data library powering this extension

---

## License

MIT
