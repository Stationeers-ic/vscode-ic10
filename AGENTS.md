# AGENTS.md - VS Code IC10 Extension

## Quick Start

```bash
bun install
npm run compile
bun test
```

## Commands

| Command | Purpose |
|---------|---------|
| `bun test` | Run all tests |
| `npm run compile` | Compile TypeScript (main code) |
| `npm run watch` | Watch mode for TypeScript |
| `bun run fix` | Fix lint + format issues (Biome) |
| `npm run generate:grammar` | Regenerate TextMate grammar from @stationeers-ic/ic10 |
| `npm run generate:schema` | Regenerate JSON schema from GitHub |
| `npm run build:webview` | Build React webview (Vite) |
| `npm run dev` | Watch mode for webview (Vite) |
| `npm run open` | Open VS Code with extension loaded |
| `npm run package` | Package extension (.vsix) |

**CI order**: `lint` → `format:check` → `compile` → `test` → `package`

## Architecture

**Entry point**: `src/extension.ts` — activates LSP, debug, custom editor

**LSP Server** (`src/lsp/server.ts`):
- Semantic highlighting, diagnostics, completions, hover, go-to-definition
- Uses `@stationeers-ic/ic10` for validation (sandbox mode only)
- i18n must be initialized before using `@stationeers-ic/ic10`

**Debug Adapter** (`src/debug/`):
- `adapter.ts` — DAP protocol
- `session.ts` — real context execution
- `provider.ts` — launch config

**Custom Editor** (`src/editor/ic10-editor.ts`):
- Visual editor for `.ic.json` files
- React webview (`src/webview/`) built with Vite

**Generated Files** (DO NOT EDIT):
- `syntaxes/ic10.tmLanguage.json` — regenerate with `npm run generate:grammar`
- `schemas/ic-env.schema.json` — regenerate with `npm run generate:schema`
- `out/` — compiled JavaScript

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

Tests cover: package.json validation, grammar structure, analyzer functionality.

## Environment Files (.ic.json)

Format — chips reference `.ic10` source via `file` field:
```json
{
  "version": 1,
  "chips": [{ "id": 1, "file": "test.ic10" }],
  "devices": [{ "id": 1, "PrefabName": "StructureCircuitHousingCompact", "chip": 1, "ports": [{ "port": "default", "network": "base" }] }],
  "networks": [{ "id": "base", "type": "data" }]
}
```

Generate from `.ic10` file: run `ic10.generateEnvironment` command or click toolbar icon.

## Common Tasks

### Update guide

Edit `src/guide.ts` — add string key to `GuideStrings` interface, add `en`/`ru` translations, use `${s.yourKey}` in HTML template.

### Add snippet

Edit `snippets/ic10.json`.

### Debug extension

1. Press F5 in this folder
2. Opens new VS Code with extension loaded
3. Open `sampleWorkspace/test.ic10`
4. Ensure `sampleWorkspace/test.ic.json` exists

## Critical Gotchas

### Biome breaks useMemo dependency arrays (CRITICAL)

Biome's `useExhaustiveDependencies` rule aggressively removes `version` from `useMemo` dependency arrays, even when `version` is the recalculation trigger. This causes runtime `ReferenceError: version is not defined`.

**Fix**: Place `biome-ignore` comment BEFORE the `useMemo` call, NOT inside the function body:
```typescript
// CORRECT — biome-ignore before the variable declaration:
// biome-ignore lint/correctness/useExhaustiveDependencies: version triggers recalculation
const initialNodes: Node[] = useMemo(() => {
  return devices.map(...);
}, [version, selectedNodeId, nodePositions]);

// WRONG — biome-ignore inside the body has no effect:
const initialNodes: Node[] = useMemo(() => {
  // biome-ignore lint/correctness/useExhaustiveDependencies: ...  ← IGNORED
  return devices.map(...);
}, [selectedNodeId, getDefaultPosition, devices.map]); // biome silently rewrites this
```

The `version` counter in the store is the primary trigger for re-renders. Without it in dependencies, nodes/edges never update after initial load.

### `npm run compile` does NOT check webview TypeScript

The main compile (`tsc -p tsconfig.src.json`) only checks extension code. Webview errors are invisible until Vite build:
```bash
npm run compile              # extension only
npx tsc -p src/webview/tsconfig.json --noEmit  # webview only
npm run build:webview        # both (Vite)
```

### builder.init() — do NOT call runner.init() after

```typescript
// CORRECT:
const builder = Builer.from(envJson);
await builder.init();  // Initializes all runners
const runners = Array.from(builder.Runners.values());
runners[0].switchContext("real");

// WRONG — causes "Label already defined" error:
await builder.init();
runner.init();  // DON'T DO THIS!
```

### Environment JSON → Builder format

Before passing to `Builer.from()`, remove `file` field and inject `code`:
```typescript
delete chipConfig.file;
chipConfig.code = fs.readFileSync(path.resolve(envDir, chipConfig.file), "utf-8");
const builder = Builer.from(JSON.stringify(envData));
```

### Semantic token position tracking

Track position through the line to locate each argument correctly:
```typescript
let searchFrom = instructionStart + parts[0].length;
for (const arg of parts.slice(1)) {
  const argStart = line.indexOf(arg, searchFrom);
  searchFrom = argStart + arg.length;
}
```

### i18n initialization required

Before using `@stationeers-ic/ic10`:
```typescript
import { i18n, Languages } from "@stationeers-ic/ic10";
await i18n.init({ lng: vscodeLocale, fallbackLng: "en", resources: Languages });
```

### Webview build

React webview in `src/webview/` is built separately with Vite. Run `npm run build:webview` or `npm run dev` for watch mode.

### `Builer` class name typo

The upstream `@stationeers-ic/ic10` library uses `Builer` (not `Builder`). This is not a bug — use `Builer.from()` and `Builer.toData()` as-is.

### Store mutation pattern

Every structural change (add/remove device/network, port changes) follows serialize-modify-rebuild:
```typescript
const data = builder.toData();       // serialize
data.devices.push(newDevice);         // modify
const newBuilder = Builer.from(JSON.stringify(data));  // rebuild
return { builder: newBuilder, version: state.version + 1 };  // increment version
```
Direct mutation of Builder's Maps does NOT trigger React re-renders. The `version` counter is the re-render trigger.

## Registered Commands

| Command | Description |
|---------|-------------|
| `ic10.validate` | Validate current IC10 file |
| `ic10.generateEnvironment` | Generate .ic.json from .ic10 file |
| `ic10.validateAll` | Validate all IC10 files |
| `ic10.toggleLinting` | Toggle linting on/off |
| `ic10.showGuide` | Show user guide |
| `ic10.openEditor` | Open visual editor |
| `ic10.saveEnvironment` | Save environment from visual editor |
| `ic10.openWithBuiltInEditor` | Switch to JSON editor |
| `ic10.openWithVisualEditor` | Switch to visual editor |

## Debug Configurations

| Name | Description |
|------|-------------|
| `Extension Ic10-vscode` | Launch extension host |
| `IC10: Launch` | Debug IC10 file with environment |

## Dependencies

- `@stationeers-ic/ic10` — IC10 emulator and game data
- `vscode-languageclient` / `vscode-languageserver` — LSP
- `vscode-debugadapter` — DAP
- `react` / `react-dom` / `@xyflow/react` / `zustand` — visual editor webview
- `@biomejs/biome` — linting/formatting
- `typescript` — type checking
- `@vscode/vsce` — packaging

## визуализация сети в редакторе.

1. Линии, соединяющие ноды, должны быть прямыми.
2. Точки подключения:
* Порты, принимающие данные, должны быть сверху.
* Остальные порты располагаются по бокам: слева — входы, справа — выходы, питание — снизу.
* Если на одной стороне больше одной точки, располагайте их на равном расстоянии от краев и друг от друга (flex).
3. Соединения:
* У одной точки может быть несколько соединительных линий.
* При начале соединения точки, с которыми невозможно соединиться (не того типа), становятся серыми и отключаются.
* В конце соединения запускается алгоритм поиска подходящей сети.
4. Поиск подходящей сети:
* Сначала проверьте, есть ли сеть у точки, к которой присоединяются.
* Затем проверьте, есть ли сеть у точки, от которой ведут соединение.
* Если сеть есть только у одной точки, возьмите её.
* Если сети есть у обеих точек, выберите сеть с более высоким ID.
5. Разделение сетей:
* Каждый отрезок сети можно удалить.
* Если после удаления отрезка остаются две разные части, создайте новую сеть с тем же типом, но новым ID.
6. У одного порта устройства может быть одновременно два типа, например data и power.
* Порт имеет уникальную сеть для каждого типа, то есть 1 сеть power, одна data.
7. направление порта в данном случае не имеет значения