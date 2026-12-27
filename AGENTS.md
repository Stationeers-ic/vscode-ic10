# AGENTS.md - VS Code IC10 Extension

## Quick Start

```bash
bun install
npm run compile
bun test
```

## Commands

| Command                    | Purpose                                           |
| -------------------------- | ------------------------------------------------- |
| `bun test`                 | Run all tests                                     |
| `npm run compile`          | Compile TypeScript (extension only)               |
| `npm run build:webview`    | Build React webview (Vite)                        |
| `bun run fix`              | Fix lint + format issues (Bun)                    |
| `bun run check`            | Type-check the extension project with `bun check` |
| `npm run watch`            | Watch mode for TypeScript                         |
| `npm run dev`              | Watch mode for webview (Vite)                     |
| `npm run generate:grammar` | Regenerate TextMate grammar                       |
| `npm run generate:schema`  | Regenerate JSON schema                            |
| `npm run package`          | Package extension (.vsix)                         |
| `npm run open`             | Open VS Code with extension loaded                |

**CI order**: `lint` → `format:check` → `check` → `compile` → `test` → `package`

## Release Rules

- Release `ic10` and `IcX` first. Confirm the required versions are available on npm, then update `package.json`, `bun.lock`, and `package-lock.json`. Use the published `@stationeers-ic/icx` package directly.
- Update `version` in `package.json` according to Semantic Versioning and synchronize the root versions in `package-lock.json`.
- Record every change in `CHANGELOG.md` as it is made, including dependency and bundled-library updates. Add entries under `Unreleased`, grouped under `Added`, `Changed`, and `Fixed` as applicable; the Guide changelog tab is generated from this file.
- At release, replace `Unreleased` with a dated entry for the same version. Include all user-visible extension and bundled-library changes since the previous release.
- Run `bun run fix`, inspect the diff, and run the full `bun run build:sh`. It must pass lint, format check, extension bundling, tests, webview/guide builds, and VSIX packaging.
- Commit and push `master`. The current branch-based CI workflow targets `main`, so a push to `master` does not trigger it; the local full build is the required pre-push gate.
- To publish, create a GitHub release with a tag for the new version. Creating the release triggers the `Publish to VS Code Marketplace` GitHub Actions workflow, which publishes the extension to the Marketplace; monitor the workflow to completion. A Git push alone does not create a Marketplace release.

## Architecture

```
src/
├── extension.ts              ← entry point: activates LSP, debug, custom editor
├── icx/
│   └── client.ts             ← IcX LSP client and compiler command
├── lsp/
│   ├── server.ts             ← LSP server (semantic tokens, diagnostics, completion, hover)
│   ├── ic10-analyzer.ts      ← uses @stationeers-ic/ic10 for validation
│   ├── semantic-tokens.ts    ← token colorization
│   ├── completion.ts         ← context-aware autocompletion
│   ├── hover.ts              ← hover info
│   └── formatting.ts         ← code formatting
├── debug/
│   ├── adapter.ts            ← DAP protocol
│   ├── session.ts            ← real context execution
│   ├── provider.ts           ← launch config
│   └── network.ts            ← debug network
├── editor/
│   ├── ic10-editor.ts        ← custom editor for .ic.json files and plugin-store messages
│   └── plugin-store.ts       ← validated HTTPS catalogs, downloads, hashes, and installation
├── webview/                   ← React webview (built separately with Vite)
│   ├── App.tsx               ← root component
│   ├── store.ts              ← zustand store (Builder state management)
│   ├── constants.ts          ← network types, port colors, port sides
│   ├── meta.ts               ← meta encoding/decoding for .ic.json
│   ├── vscode.ts             ← VS Code API bridge
│   ├── types/index.ts        ← shared types
│   ├── hooks/
│   │   ├── useDeviceData.ts  ← device catalog data from @stationeers-ic/ic10
│   │   └── useKeyboardShortcuts.ts
│   └── components/           ← UI components (one responsibility each)
│       ├── Editor.tsx        ← React Flow canvas + connection logic
│       ├── DeviceNode.tsx    ← React Flow node for devices
│       ├── NetworkEdge.tsx   ← React Flow edge for networks
│       ├── SidePanel.tsx     ← tab container + property views
│       ├── PropertyEditor.tsx ← device property editor (ports/props/slots)
│       ├── PortsTab.tsx      ← port-to-network mapping
│       ├── PropsTab.tsx      ← device property values
│       ├── SlotsTab.tsx      ← equipment slots
│       ├── ChipsTab.tsx      ← chip list management
│       ├── DevicesTab.tsx    ← device list + catalog browser
│       ├── DeviceCatalog.tsx ← searchable device catalog
│       ├── NetworksTab.tsx   ← network list management
│       ├── NetworkDetails.tsx← network property editor
│       ├── ContextMenu.tsx   ← right-click context menu
│       ├── TabBar.tsx        ← reusable tab bar
│       └── EmptyState.tsx    ← reusable empty state
├── guide.ts                   ← user guide (HTML-based)
└── snippets/                  ← IC10 code snippets
```

### Device plugin security

Device behavior plugins run in a separate worker and per-attachment VM contexts. `src/debug/device-plugins.ts` owns the worker RPC lifecycle, `device-plugin-worker.ts` creates contexts without Node.js host globals, `device-plugin-facade.ts` builds snapshot facades, and `device-plugin-commands.ts` validates and applies allowlisted device mutations. `device-plugin-security.ts` rejects dangerous source capabilities before loading. Plugins never receive live host objects; preserve worker timeouts, memory limits, and command validation when changing the API.

### IcX integration

`src/icx/client.ts` starts the bundled IcX language server through Node IPC. `src/icx/compiler.ts` is shared by compile-on-save, the compile command, and debug launch resolution. The extension uses the published `@stationeers-ic/icx` package; `tools/bundle.ts` bundles its compiled compiler and language server from `dist/` into `out/` with no Bun runtime dependency. IcX uses both `syntaxes/icx.tmLanguage.json` and LSP semantic tokens. `icx.compileOnSave` is enabled by default and compiles saved `.icx` documents without opening the generated files. The compiler loads the adjacent `<source>.ic.json` environment, resolves housing pins to prefabs, and uses device metadata for property existence and Read/Write diagnostics, completion, hover, and semantic tokens. Document formatting uses IcX's token-aware formatter with VS Code indentation options; `icx.formatOnSave` optionally applies it before compilation on save.

Raw IC10 completion and hover live in `IcX/src/lsp/ic10-shared.ts` and are consumed by both language servers. `snippets/ic10.json` is registered for both `ic10` and `icx`; `snippets/icx.json` contains only high-level IcX constructs. Package contributions use `package.nls.json`/`package.nls.ru.json`, while runtime IcX/debug messages use `src/i18n.ts`. F5 on `.icx` compiles the active buffer, writes generated IC10 plus `<source>.m.json`, and launches the IC10 adapter. `src/debug/session.ts` keeps per-chip source maps so breakpoints, current locations, and stack frames reference the original IcX source. The resolved launch `program` remains the IcX source, while `ic10Program` points to the generated executable. Multi-housing launch configurations can select the main output with `housing`.

`src/icx/compiler.ts` emits compilation results for the Activity Bar housing resource view. `src/icx/resource-view.ts` tracks the active IcX document and renders the view, while `src/icx/resource-usage.ts` generates the themed, scriptless HTML progress bars from each output's `memUsage`. Bar width represents used capacity and the green/yellow/red/burgundy color represents remaining capacity.

### Generated Files (DO NOT EDIT)

- `syntaxes/ic10.tmLanguage.json` and `syntaxes/icx.tmLanguage.json` — regenerate with `npm run generate:grammar`
- `schemas/ic-env.schema.json` — regenerate with `npm run generate:schema`
- `out/` — compiled JavaScript

### Build Separation

Independent TypeScript projects and build steps:

- **Extension**: `bun check -p tsconfig.src.json` and `bun tools/bundle.ts` → `out/` (CommonJS, Node)
- **Webview**: `vite build --config src/webview/vite.config.ts` → `out/webview/` (ESNext, browser)

`bun run check` validates extension code. Webview errors are invisible until `npm run build:webview`.

## Code Style

Bun formatter and linter enforce:

- **Indentation**: 2 spaces
- **Quotes**: double
- **Line width**: 120 chars
- `noExplicitAny`: disabled
- `.prettierignore` and `.eslintignore`: exclude `out/`, `tests/`, `node_modules/`

Run `bun run fix` before committing.

## Testing

```bash
bun test                                    # all tests
bun test tests/extension.test.ts           # specific file
```

Tests cover: package.json validation, grammar structure, analyzer functionality.

## @stationeers-ic/ic10 API Reference

This is the core library for IC10 emulation and game data. Understanding its API is critical.

### Initialization (REQUIRED before use)

```typescript
import { i18n, Languages } from "@stationeers-ic/ic10";
await i18n.init({ lng: "en", fallbackLng: "en", resources: Languages });
```

### Core Classes

**`Builer`** (note: upstream typo, not `Builder`) — environment container

- `Builer.from(jsonString)` — parse JSON env into Builder
- `builder.init()` — initialize all runners (call once, do NOT call `runner.init()` after)
- `builder.toData()` — serialize back to `EnvSchema` JSON
- `builder.toYaml()` / `builder.toJson()` — export formats
- `builder.Chips` — `Map<number, Chip>`
- `builder.Devices` — `Map<number, Device>`
- `builder.Networks` — `Map<string, Network>`
- `builder.Runners` — `Map<number, Ic10Runner>`

**`Device`** — abstract base for all devices

- `device.id` — numeric ID
- `device.rawData` — static device definition from `DEVICES` (PrefabName, connections, logics, slots, tags, image)
- `device.ports` — `DevicePorts` (iterable: yields `{ port, index, network, isDefault }`)
- `device.props` — `DeviceProps | undefined` (iterable: yields `{ logicName, value }`)
- `device.slots` — `DeviceSlots | undefined`
- `device.memory` — `StackInterface | undefined`
- `device.hasMemory` / `device.hasProps` / `device.hasSlots` — capability checks

**`Housing extends Device`** — circuit housing (holds a chip)

- `housing.chip` — `Chip | undefined`
- `housing.connectedDevices` — `Map<number, Device>`

**`DevicePorts`** — port management

- `DevicePorts.getPortTypes(portName)` — returns `NetworkType[]` (e.g. `["data"]`, `["power"]`, `["data", "power"]`)
- `device.ports.getAllPorts()` — `BiMap<PortType, number>` (port name → index)
- `device.ports.getPortIndex(type)` — index or -1
- `device.ports.getDataPortIndex()` — shortcut for data port
- `device.ports.hasPort(type)` — check existence
- `device.ports[Symbol.iterator]()` — yields `{ port, index, network, isDefault }`

**`Network`** — network container

- `network.id` — string ID (e.g. "base", "network1")
- `network.type` — `NetworkType`: `"data" | "power" | "chute" | "pipe" | "wireless" | "landing"`
- `network.devices` — `Set<Device>`

**`BiMap<K, V>`** — bidirectional map

- `getByKey(key)` / `getByValue(value)` — lookup
- `hasKey(key)` / `hasValue(value)` — existence check

### Device Catalog

```typescript
import { DeviceClasses, DevicesByPrefabName } from "@stationeers-ic/ic10";

// Iterate all device classes:
for (const cls of DeviceClasses) {
  const instance = new cls({});
  const rawData = instance.rawData; // DeviceType
}

// Lookup by PrefabName:
const devInfo = DevicesByPrefabName["StructureCircuitHousingCompact"];
```

**`DeviceType`** (from `DEVICES`):

- `PrefabName`, `Title`, `image`, `connections`, `logics`, `slots`, `tags`, `hasChip`, `hasMemory`

### Connection Types

```typescript
type ConnectionsType = (
  | "Data Input"
  | "Data Output"
  | "Power Input"
  | "Power Output"
  | "Power and Data Input"
  | "Power and Data Output"
  | "Pipe Input"
  | "Pipe Output"
  | "Pipe Input 2"
  | "Pipe Output 2"
  | "Pipe Waste"
  | "Pipe Liquid Input"
  | "Pipe Liquid Output"
  | "Pipe Liquid Input 2"
  | "Pipe Liquid Output 2"
  | "Pipe Liquid Waste"
  | "Chute Input"
  | "Chute Output"
  | "Chute Input 2"
  | "Chute Output 2"
  | "Landing Pad Input"
  | "Connection"
)[];
```

### Environment JSON Format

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

Before passing to `Builer.from()`, replace `file` with `code`:

```typescript
delete chipConfig.file;
chipConfig.code = fs.readFileSync(path.resolve(envDir, chipConfig.file), "utf-8");
const builder = Builer.from(JSON.stringify(envData));
```

## Webview Component Guidelines

### SOLID Principles

- **SRP**: Each component does one thing. `PortsTab` handles port mapping. `PropsTab` handles property values. `DeviceCatalog` handles search/filter. Don't merge responsibilities.
- **OCP**: Components accept props and render. New device types don't require component changes — they come from `@stationeers-ic/ic10` data.
- **LSP**: Components render based on data shape, not concrete types. `DeviceNode` renders any `Device` subclass.
- **ISP**: Components expose narrow interfaces. `EmptyState` takes `icon`, `title`, `description` — nothing else.
- **DIP**: Components depend on zustand store (abstraction), not on `Builer` directly. Store handles Builder mutations.

### Styling Rules

- **CSS files per component**: `ComponentName.css` imported by `ComponentName.tsx`
- **BEM naming**: `.block__element--modifier` (e.g. `.device-node__handle--disabled`)
- **VS Code variables**: All colors via `var(--vscode-...)` — never hardcoded hex in components
- **Shared utility classes** in `styles.css`: `.text-input`, `.select-input`, `.btn-add`, `.btn-delete`, `.btn-danger`, `.flex-col-gap`, `.badge`
- **No inline styles** except dynamic values (position, width from props)
- `styles.ts` was removed — all styles are CSS classes now

### Store Pattern

Every structural change (add/remove device/network, port changes) follows serialize-modify-rebuild:

```typescript
const data = builder.toData(); // serialize
data.devices.push(newDevice); // modify
const newBuilder = Builer.from(JSON.stringify(data)); // rebuild
return { builder: newBuilder, version: state.version + 1 }; // increment version
```

Direct mutation of Builder's Maps does NOT trigger React re-renders. The `version` counter is the re-render trigger. Local edits also increment `dirtyRevision`, which drives autosave; external document loads and Undo increment only `version`.

## Critical Gotchas

### useMemo recalculation version

`version` is an intentional `useMemo` dependency because it triggers recalculation after structural Builder changes. Keep it in the dependency arrays in `src/webview/components/Editor.tsx`; `react-hooks/exhaustive-deps` is disabled in `bunfig.toml` for this store pattern.

### Builer class name typo

The upstream library uses `Builer` (not `Builder`). Use `Builer.from()` and `Builer.toData()` as-is.

### builder.init() — do NOT call runner.init() after

```typescript
// CORRECT:
const builder = Builer.from(envJson);
await builder.init();
runners[0].switchContext("real");

// WRONG — causes "Label already defined" error:
await builder.init();
runner.init();
```

### Network split on disconnect

When disconnecting an explicitly stored edge, the store removes that record and checks graph connectivity without it. If disconnected, it splits into separate networks with the same type but new IDs. See `disconnectEdgeLogic` in `webview/logic/network-logic.ts`.

### Port compatibility

A port can support multiple network types (e.g. `"Power and Data Input"` supports both `"data"` and `"power"`). `DevicePorts.getPortTypes(portName)` returns all compatible types. When connecting, types must overlap.

## Environment Files (.ic.json)

Generate from `.ic10` file: run `ic10.generateEnvironment` command or click toolbar icon.

## Common Tasks

### Update guide

Edit the React sections in `src/guide/sections/`, add the English and Russian strings to `src/guide/i18n/en.json` and `src/guide/i18n/ru.json`, and compose the sections in `src/guide/App.tsx`. Keep the full IC10 specifications in `src/guide/content/IC10_LANGUAGE.md` and `src/guide/content/IC10_LANGUAGE_ru.md`. The changelog tab reads `CHANGELOG.md`, which must document every change, including library and dependency updates. Run `bun run build:guide` to regenerate `out/guide/en.html` and `out/guide/ru.html`.

Agents must maintain guide badge expiration dates in `src/guide/badges.ts` whenever they add or update a corresponding user-visible feature:

- For a new feature, add a `<GuideBadge kind="new" ... />` and set its expiration date to three calendar months from the current date.
- For an update to an existing feature, add or refresh `<GuideBadge kind="updated" ... />` and set its expiration date to one calendar month from the current date.
- Use the actual current date, ISO `YYYY-MM-DD` format, and a separate expiration entry for each guide section. Attach the badge to the section heading and pass its date from `badgeExpirations`.
- Expiration dates are inclusive. `GuideBadge` omits expired badges from subsequent guide builds; do not extend a date unless the feature receives another corresponding addition or update.

### Add snippet

Edit shared `snippets/ic10.json` for raw IC10 constructs available in both languages, or `snippets/icx.json` for IcX-only syntax.

### Debug extension

1. Press F5 in this folder
2. Opens new VS Code with extension loaded
3. Open `sampleWorkspace/test.ic10`, `sampleWorkspace/test.icx`, or `sampleWorkspace/test.ic.json`
4. Ensure `sampleWorkspace/test.ic.json` exists when testing the visual environment editor
5. Use `IcX: Compile Active File` on an `.icx` file to generate programs beside the source and a `<source-name>.m.json` manifest

### Regenerate devices data

```bash
npm run generate:devices
```

## Registered Commands

| Command                      | Description                                                                                             |
| ---------------------------- | ------------------------------------------------------------------------------------------------------- |
| `ic10.validate`              | Validate current IC10 file                                                                              |
| `ic10.generateEnvironment`   | Generate .ic.json from .ic10 file                                                                       |
| `ic10.validateAll`           | Validate all IC10 files                                                                                 |
| `ic10.toggleLinting`         | Toggle linting on/off                                                                                   |
| `ic10.showGuide`             | Show user guide                                                                                         |
| `ic10.openEditor`            | Open visual editor                                                                                      |
| `ic10.saveEnvironment`       | Save environment from visual editor                                                                     |
| `ic10.openWithBuiltInEditor` | Switch to JSON editor                                                                                   |
| `ic10.openWithVisualEditor`  | Switch to visual editor                                                                                 |
| `ic10.debugEnvironment`      | Debug the first chip of the active `.ic.json` environment                                               |
| `ic10.configureVscodeIcons`  | Install IC10 file-icon overrides into the optional `vscode-icons` extension and apply its customization |
| `icx.compile`                | Compile the active `.icx` file beside the source with a `<source-name>.m.json` manifest                 |

## Dependencies

- `@stationeers-ic/icx` — published IcX compiler and language server
- `@stationeers-ic/ic10` — IC10 emulator, device catalog, and game data
- `@xyflow/react` — React Flow for visual node editor
- `zustand` — state management (webview store)
- `react` / `react-dom` — UI framework
- `vscode-languageclient` / `vscode-languageserver` — LSP
- `vscode-debugadapter` — DAP
- Bun 1.5 — linting, formatting, and type checking
- `typescript` — editor support and watch mode
- `vite` — webview bundler
- `@vscode/vsce` — packaging

## Network Visualization Rules

1. Connecting lines between nodes must be straight (use `getSmoothStepPath` with `borderRadius: 10`)
2. Port placement: data ports top, inputs left, outputs right, power bottom. Equal spacing with flex.
3. One handle can have multiple edges. During connection, incompatible handles become disabled (grey).
4. Network lookup on connect uses the exact selected `device + port`, never another network of the same type on that device. If neither port is connected, create a network; if both use different networks, merge source into target.
5. Persist actual edges as `ConnectionRecord[]` in `meta.editor.connections`. Legacy `connectionOrder` is only a migration fallback. Removing an edge recomputes graph components and splits only disconnected components.
6. A port can have two types simultaneously (e.g. data + power). Each type gets its own unique network.
7. Port direction does not affect connection logic.
