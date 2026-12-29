# IC10 Language Support for VS Code

<!-- [![CI](https://github.com/Stationeers-ic/vscode-ic10/actions/workflows/ci.yml/badge.svg)](https://github.com/Stationeers-ic/vscode-ic10/actions/workflows/ci.yml) -->

[![Version](https://img.shields.io/visual-studio-marketplace/v/Traineratwot.stationeers-ic10)](https://marketplace.visualstudio.com/items?itemName=Traineratwot.stationeers-ic10)
[![Installs](https://img.shields.io/visual-studio-marketplace/i/Traineratwot.stationeers-ic10)](https://marketplace.visualstudio.com/items?itemName=Traineratwot.stationeers-ic10)
[![License](https://img.shields.io/badge/license-GPL--3.0-blue)](LICENSE)

Full IDE support for the **IC10 programming language** and the high-level **IcX language** used in [Stationeers](https://store.steampowered.com/app/544550/Stationeers/). Write, lint, compile, debug, and visually design your programs directly in VS Code.

---

## Installation

Install [Stationeers ic10](https://marketplace.visualstudio.com/items?itemName=Traineratwot.stationeers-ic10) from the VS Code Marketplace (extension ID `Traineratwot.stationeers-ic10`), or open Extensions (`Ctrl+Shift+X`) and search for `Stationeers ic10`. The built-in guide opens automatically after installation or an update.

![Stationeers ic10 extension on the VS Code Marketplace](images/screenshots/marketplace-install.png)

## Quick Start

1. **Create a file** — create a file with `.ic10` or `.ic` extension in your project
2. **Write code** — the extension automatically highlights syntax and shows errors

```
alias Sensor d0
alias Light d1

main:
    l r0 Sensor Temperature
    s Light Setting r0
    yield
    j main
```

3. **Generate environment** — use the **IC10: Generate Environment** command from the context menu or command palette (`Ctrl+Shift+P`). This creates a `.ic.json` file with device configuration
4. **Debug** — press `F5` and select **IC10: Launch**

---

## Features

### Syntax Highlighting

Instructions, registers, devices, constants, aliases, labels — all highlighted with distinct colors.

### Semantic Highlighting

Language-server-driven token colors for instructions, registers, devices, aliases, labels, properties, and constants.

![IC10 editor with syntax highlighting, Outline symbols, and status bar](images/screenshots/ic10-editor.png)

### Linting

Errors and warnings appear in real time. Checks argument counts, types, undefined symbols. Powered by `@stationeers-ic/ic10` sandbox validation with i18n support.

![Inline diagnostics and Problems panel](images/screenshots/ic10-lint-problems.png)

### Autocompletion

Context-aware argument hints. After `s` — devices, after `s d0` — properties (Setting, On...). Completions for instructions, registers (r0-r17, sp, ra), devices (d0-d5, db), and all game constants.

![Instruction completions](images/screenshots/ic10-completion-instructions.png)

![Context-aware property completions](images/screenshots/ic10-completion-properties.png)

### Hover Documentation

Hover over any element to see detailed information:

| Element                           | Shows                                                       |
| --------------------------------- | ----------------------------------------------------------- |
| Instructions (`add`, `l`, `s`...) | Description, arguments, example                             |
| Aliases (`Sensor`)                | Definition (e.g. `alias Sensor d0`), type (device/register) |
| Properties (`Temperature`)        | Type, description, value range                              |
| Constants (`HASH("...")`)         | Numeric value (decimal + hex)                               |
| Registers (`r0`..`r17`)           | Associated alias if defined, otherwise "Register N"         |
| Defines (`MAX_TEMP`)              | Defined value (e.g. `define MAX_TEMP 100`)                  |
| Labels (`main`)                   | Line number where the label is defined                      |

![Instruction hover documentation with arguments](images/screenshots/ic10-hover-instruction.png)

### Debugger

Full Debug Adapter Protocol (DAP) implementation with breakpoints, step-through execution, and variable inspection using real context.

| Feature           | Description                                                       |
| ----------------- | ----------------------------------------------------------------- |
| **Breakpoints**   | Click on line number. Conditional: right-click → "Edit Condition" |
| **Scopes**        | Registers (r0-r17), Devices (d0-d5, db), Aliases                  |
| **Debug Console** | Type `r0`, `d0`, `Sensor` to inspect values                       |
| **Step/Continue** | F10 (step over), F11 (step into), F5 (continue)                   |

![IC10 debugging with registers and inline values](images/screenshots/debug-ic10-registers.png)

![IC10 debugging scopes: Devices, Aliases, and Defines](images/screenshots/debug-ic10-devices.png)

### Navigation & Refactoring

| Feature                 | Shortcut      | Description                                                |
| ----------------------- | ------------- | ---------------------------------------------------------- |
| **Go to Definition**    | Ctrl+Click    | Jump to alias or label definition                          |
| **Find All References** | Shift+F12     | Show all usages of alias/label                             |
| **Rename Symbol**       | F2            | Rename alias/label across the entire file                  |
| **Document Symbols**    | Outline panel | Shows all aliases, defines, and labels                     |
| **Formatting**          | Shift+Alt+F   | Normalizes indentation, removes trailing whitespace        |
| **Code Actions**        | Ctrl+.        | Light bulb suggests fixes: "Did you mean?", "Create alias" |

### Visual Environment Editor

Visual node-based editor for `.ic.json` environment files. Drag-and-drop devices, connect ports, configure networks.

- **Node Canvas** — drag devices on the canvas. MiniMap for navigation, zoom controls, snap-to-grid positioning
- **Port Connections** — drag from one port to another to create network connections. Incompatible ports are greyed out during drag
- **Device Catalog** — browse all Stationeers devices with images, search by name, filter by tags (Logic, Power, Pipe, etc.)
- **Property Editor** — select a device to edit its Ports (network mapping), Props (logic values), Slots (equipment), Plugins (`.cjs` behavior scripts), and, for housings, Pins (`d0`–`d5` device bindings)
- **Auto-Save** — changes are saved automatically to the `.ic.json` file with a short delay

**Side Panel Tabs:**

| Tab          | Description                                                                 |
| ------------ | --------------------------------------------------------------------------- |
| **Chips**    | Manage chips linked to `.ic10` code files                                   |
| **Devices**  | Add devices from the catalog, view and edit device properties               |
| **Networks** | View and manage networks (Data, Power, Pipe, Chute, Landing)                |
| **Store**    | Browse device plugin catalogs, download plugins, and attach them to devices |

**Network Types:**

| Type      | Color  | Purpose        |
| --------- | ------ | -------------- |
| `data`    | Green  | Data transfer  |
| `power`   | Red    | Power supply   |
| `pipe`    | Yellow | Pipes (gas)    |
| `chute`   | White  | Conveyor belts |
| `landing` | Pink   | Landing pads   |

Select a network in the editor to set initial `Channel0`–`Channel7` values (stored in `networks[].props` and accessible from IC10 via `Channel0`–`Channel7`). Leave a field empty to use the game default.

![Visual environment editor canvas and device list](images/screenshots/environment-overview.png)

![Housing pin mapping (`d0`–`d5`) to connected devices](images/screenshots/environment-pins.png)

![Housing network ports mapping](images/screenshots/environment-ports.png)

![Device catalog with tag filters and device images](images/screenshots/environment-catalog.png)

![Network channels initial values and connected devices](images/screenshots/environment-networks.png)

Switch between visual editor and raw JSON: right-click tab → **Open Visual Editor** or **Open as JSON**.

### Plugin Store and Device Plugins

The **Store** tab in the visual environment editor searches the official [`ic10-device-plugins`](https://github.com/Stationeers-ic/ic10-device-plugins) catalog and custom HTTPS repositories (`ic10.plugins.repositories`). Downloads are verified against the catalog's SHA-256 hash and saved to `ic10.plugins.downloadDirectory` (default `~/.ic10/plugins`). Use **Download** to fetch only, or choose a target device and click **Download & attach** to attach it immediately; plugins recommended for that device's prefab are highlighted. Repositories, plugin descriptions, and settings are localized.

You can also attach project-local `.cjs` scripts in the **Plugins** tab of a device's property editor (order in the list is execution order). During debugging, plugins run in a separate sandboxed worker VM with no filesystem, network, process, or module-loading access, validated device commands, and execution/memory limits. The built-in guide includes a **Plugin Development** tab with the full plugin API and examples.

![Plugin Store with recommended plugins and Download & attach buttons](images/screenshots/plugin-store.png)

### Status Bar

When an IC10 file is active, the status bar shows `$(code) IC10` with real-time error and warning counts.

### IC10 Warnings Output Channel

Errors without a precise code location (e.g. environment or runtime errors) are shown in a dedicated **IC10 Warnings** output channel instead of highlighting code. Open it via **View → Output** and select **IC10 Warnings** from the dropdown.

---

## IcX Language Support

[IcX](https://github.com/Stationeers-ic/IcX) is a high-level language that compiles to IC10. It adds named variables, expressions, arrays, device properties, structured conditionals, loops, and multiple housing programs. You can also mix high-level IcX code with raw IC10 instructions.

Create a `.icx` file to get started:

```icx
use alias
alias Sensor d0
alias Light d1

var temperature = Sensor.Temperature

if temperature > 30 {
  Light.On = true
} else {
  Light.On = false
}

yield
```

The extension provides:

- **Live diagnostics** for IcX and the generated IC10, including device property access and game limits
- **Semantic highlighting and completion** for variables, devices, properties, and language constructs
- **Hover information** with register or memory allocation and generated IC10
- **Navigation and refactoring** — definitions, references, rename, and document symbols
- **Formatting** with `Shift+Alt+F`, preserving raw IC10 lines
- **Housing resource sidebar** with line, register, and stack usage bars for every generated IC10 program

![IcX hover showing register allocation and generated IC10](images/screenshots/icx-hover-allocation.png)

![IcX context-aware device property completion](images/screenshots/icx-completion.png)

### Compiling IcX

Saving an `.icx` file compiles it automatically by default. You can also run **IcX: Compile Active File** from the command palette, editor toolbar, or context menu.

The compiler writes one `.ic10` file beside the source for each housing and creates `<source-name>.m.json` with output names and source maps. A single-file program without explicit `housing` blocks uses the source basename, so `main.icx` produces `main.ic10` and `main.m.json`. Compilation errors are shown in the **IcX** output channel.

Use `use alias` to preserve device aliases in generated IC10 and `use comment` to preserve comments and add a device-connection header.

### Housing Resources

Open **IcX → Housing Resources** in the Activity Bar. After saving or compiling an `.icx` file, the sidebar shows three thin progress bars for each housing: generated IC10 lines, user registers, and statically allocated stack slots. Bar width shows used capacity; text shows `used / limit` and the remaining amount.

Colors indicate the remaining capacity: green at 50% or more, yellow from 25% to 49%, red above 1% and below 25%, and burgundy at 1% or less. The panel follows the active IcX editor and refreshes after manual compilation, compile-on-save, and compilation before debugging.

![Housing Resources sidebar with IcX editor and environment-aware hover](images/screenshots/icx-editor-hover.png)

### Device Environment

When a matching `.ic.json` environment is available, IcX resolves housing pins to device prefabs. Completion, hover, semantic tokens, and diagnostics then use each device's supported properties and Read/Write access. To debug an IcX program, open the `.icx` file and press `F5`; the extension compiles it before launching the IC10 debugger.

---

## Environment Configuration (.ic.json)

The `.ic.json` file describes the physical connection of the chip to devices:

```json
{
  "version": 1,
  "chips": [{ "id": 1, "file": "main.ic10" }],
  "devices": [
    {
      "id": 1,
      "PrefabName": "StructureCircuitHousingCompact",
      "chip": 1,
      "ports": [{ "port": "default", "network": "base" }]
    }
  ],
  "networks": [{ "id": "base", "type": "data" }]
}
```

**Generate:** right-click on `.ic10` file → **Generate IC10 Environment**.

---

## Debugging

1. Create a `.ic.json` environment (see above)
2. Open an `.ic10`, `.ic`, `.icx`, or `.ic.json` file
3. Press `F5`; no `launch.json` is required
4. Use `F10` (step over) and `F11` (step into) for step-by-step execution

For IcX, the extension compiles the current editor buffer before starting the session. Generated IC10 files and the `<source>.m.json` manifest are written beside the source. Breakpoints, stack frames, and the current execution line point to the original `.icx` source. Compilation errors stop the launch and include the source position and diagnostic code.

![IcX debugging stopped in .icx source with Debug Console output](images/screenshots/icx-debug.png)

For a multi-housing IcX program, the first output matched to the environment is selected as the main chip; the other configured chips still run in the same session.

Delete an obsolete IC10 `.vscode/launch.json`: debugging works more reliably without it. The extension recommends removal when it finds an IC10 launch configuration and logs a reminder to **Output → IC10 Warnings** on every debug launch.

## IcX snippets, hints, and localization

All IC10 snippets are registered for IcX as well, because raw IC10 instructions are valid IcX. Additional IcX snippets cover variables, arrays, conditionals, loops, device properties, housing blocks, and remote memory. Raw IC10 completion and hover use the same implementation in both languages, including argument types and game metadata.

Extension commands, settings, IcX diagnostics, LSP hints, and debugger messages follow the VS Code display language. English and Russian are supported, with English as the fallback. The IcX CLI also accepts `--lang en` or `--lang ru`.

---

## Built-in Guide

Run **IC10: Show Guide** from the command palette (`Ctrl+Shift+P`) to open the built-in reference. It follows the VS Code display language (English and Russian) and includes tabs for the IC10 guide, Plugin Development, IcX Specification, the full IC10 language specification, and the extension changelog.

![Built-in IC10 guide (Russian locale)](images/screenshots/builtin-guide.png)

## Settings

Open `Ctrl+,` and search for "IC10":

| Setting                          | Default           | Description                                         |
| -------------------------------- | ----------------- | --------------------------------------------------- |
| `ic10.linting.enabled`           | `true`            | Enable linting                                      |
| `ic10.linting.severity`          | `error`           | Diagnostic severity level                           |
| `ic10.formatting.indentStyle`    | `tab`             | Indent style (tab/space)                            |
| `ic10.formatting.indentSize`     | `4`               | Indent size                                         |
| `ic10.completion.contextAware`   | `true`            | Context-aware hints                                 |
| `ic10.debug.stopOnEntry`         | `true`            | Stop on first line                                  |
| `ic10.editor.autoOpen`           | `false`           | Auto-open visual editor for `.ic.json` files        |
| `icx.compileOnSave`              | `true`            | Automatically compile IcX files when they are saved |
| `icx.formatOnSave`               | `false`           | Format IcX files before they are saved              |
| `ic10.plugins.repositories`      | `[]`              | Additional HTTPS plugin catalogs (`name` and `url`) |
| `ic10.plugins.downloadDirectory` | `~/.ic10/plugins` | Shared download folder for plugin files             |

![Extension settings filtered in VS Code Settings UI](images/screenshots/settings.png)

---

## Commands

Open the command palette with `Ctrl+Shift+P`:

| Command                                     | Description                                                                                            |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| **IcX: Compile Active File**                | Compile the active `.icx` file beside the source with a source-map manifest                            |
| **IC10: Generate Environment**              | Create `.ic.json` from `.ic10` file                                                                    |
| **IC10: Validate File**                     | Validate the current IC10 file                                                                         |
| **IC10: Validate All Files**                | Validate every IC10 file in the workspace                                                              |
| **IC10: Toggle Linting**                    | Quickly enable or disable linting                                                                      |
| **IC10: Show Guide**                        | Open the built-in guide                                                                                |
| **IC10: Configure vscode-icons File Icons** | Add IC10 icons to `vscode-icons` and apply its customization; visible when `vscode-icons` is installed |
| **IC10: Open Visual Editor**                | Open `.ic.json` in the visual editor                                                                   |
| **IC10: Save Environment**                  | Save from the visual editor                                                                            |
| **IC10: Open With Built-In Editor**         | Switch to raw JSON editor                                                                              |

---

## Snippets

Type the prefix and press `Tab`:

| Prefix    | Description                         |
| --------- | ----------------------------------- |
| `loop`    | Main loop with yield                |
| `ifeq`    | Conditional branch if equal         |
| `ifne`    | Conditional branch if not equal     |
| `device`  | Load device property                |
| `set`     | Set device property                 |
| `math`    | Math operation (add, sub, mul, div) |
| `compare` | Compare and store result            |
| `hash`    | Hash a string value                 |
| `const`   | Define a constant                   |
| `alias`   | Create register alias               |
| `sleep`   | Sleep for N seconds                 |
| `batch`   | Batch load by device hash           |

---

## Development

```bash
# Install dependencies
bun install

# Build the extension, language servers, and built-in guide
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

- **VS Code** ^1.125.0 or newer
- **Bun** (for development and testing)
- **Node.js** 18+ (for compilation)

---

## Related

- [`IcX`](https://github.com/Stationeers-ic/IcX) — high-level language, compiler, and language server for IC10
- [`@stationeers-ic/ic10`](https://github.com/Stationeers-IC/ic10) — IC10 emulator and game data library powering this extension

---

## License

GNU General Public License v3.0 — commercial use allowed, modifications must be published under the same license.
