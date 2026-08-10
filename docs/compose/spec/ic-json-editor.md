---
feature: ic-json-editor
status: delivered
updated: 2026-08-10
branch: feature/ic-json-editor
commits: TBD
---

# IC JSON Visual Editor

## Report

**What was built** — A VS Code Webview-based visual editor for `.ic.json` environment files. The editor provides a node-based canvas using React Flow for device placement and network visualization, with a side panel for property editing. Built with React + TypeScript, Vite bundler, Zustand for state management, and React Flow for the canvas.

**Key features:**
- Node-based canvas with drag-and-drop device placement
- Color-coded network edges (data=blue, power=orange, pipe=green)
- Side panel with tabs for Chips, Devices, and Networks
- Device catalog with search and tag filtering (406 devices)
- Property editor for device configuration (ports, props, slots)
- Keyboard shortcuts (Space, Delete, arrows, Ctrl+S)
- Dark theme matching VS Code
- Bundled device data for offline use

**Verification:**
- `npm run build:webview` — Builds successfully (369 KB)
- `npm run compile` — TypeScript compiles without errors
- `bun tools/generate-devices-data.js` — Downloads 406 devices

**Journey log:**
1. Started with Preact + HTM, switched to React + React Flow per user request
2. Device data initially fetched from CDN, moved to bundled approach for offline support
3. React Flow integration required careful handling of node/edge state synchronization
4. Keyboard shortcuts needed to avoid conflicts with VS Code native shortcuts

## [S1] Problem

Manual editing of `.ic.json` files is error-prone and unintuitive. Users must understand the JSON schema, device IDs, port names, and network structure. There's no visual feedback for device connections or network topology. The current workflow requires switching between the JSON editor and documentation to configure environments.

## [S2] Design

### Overview

A VS Code Webview-based visual editor for `.ic.json` environment files. Provides a node-based canvas for device placement and network visualization, with a side panel for property editing. Built with React + TypeScript, Vite bundler, Zustand for state management, and React Flow for the node-based canvas.

### Architecture

```
vscode-ic10/
├── src/
│   └── webview/
│       ├── index.html              # Entry point
│       ├── main.tsx                # React app initialization
│       ├── App.tsx                 # Main app component
│       ├── store.ts                # Zustand store (editor state)
│       ├── components/
│       │   ├── Editor.tsx          # React Flow wrapper
│       │   ├── DeviceNode.tsx      # Custom React Flow node
│       │   ├── NetworkEdge.tsx     # Custom React Flow edge
│       │   ├── SidePanel.tsx       # Property editing panel
│       │   ├── ChipsTab.tsx        # Chip list editor
│       │   ├── DevicesTab.tsx      # Device list editor
│       │   ├── NetworksTab.tsx     # Network list editor
│       │   └── PropertyEditor.tsx  # Dynamic property fields
│       ├── hooks/
│       │   ├── useEditor.ts        # Editor state operations
│       │   └── useFileIO.ts        # VS Code file API integration
│       └── types/
│           └── index.ts            # TypeScript interfaces
├── tools/
│   └── generate-devices-data.js    # Script to fetch & bundle device data
└── data/
    └── devices.json                # Bundled device data (406 devices)
```

### Component Responsibilities

#### Editor (`Editor.tsx`)
- React Flow wrapper with controls, minimap, background
- Registers custom node types (DeviceNode) and edge types (NetworkEdge)
- Handles onNodesChange, onEdgesChange for drag/drop
- Zoom/pan built-in via React Flow

#### DeviceNode (`DeviceNode.tsx`)
- Custom React Flow node component
- Displays device icon from `assets.ic10.dev/images/`
- Shows device name on hover
- Selection state (border highlight)
- Handles (source/target) for network edges

#### NetworkEdge (`NetworkEdge.tsx`)
- Custom React Flow edge component
- Color-coded by network type (data=blue, power=orange, pipe=green)
- Animated flow direction indicator
- Click to select network

#### SidePanel (`SidePanel.tsx`)
- Three tabs: Chips, Devices, Networks
- Dynamic form generation based on device type
- Real-time validation against schema
- Auto-save on change

#### ChipsTab (`ChipsTab.tsx`)
- List of chips with ID and file path
- Add/remove chips
- File picker for .ic10 files
- Register/stack configuration

#### DevicesTab (`DevicesTab.tsx`)
- Device catalog (searchable/filterable)
- Add device from catalog
- Configure ports and networks
- Set initial property values

#### NetworksTab (`NetworksTab.tsx`)
- List of networks with type and ID
- Add/remove networks
- Network type selector (data/power/pipe)
- Visual indicator of connected devices

### Data Flow

```
┌─────────────────────────────────────────────────────────────┐
│                    VS Code Extension Host                    │
├─────────────────────────────────────────────────────────────┤
│  extension.ts                                               │
│  ├── Registers webview provider for *.ic.json               │
│  ├── Provides device data (bundled JSON)                    │
│  └── Handles file read/write via VS Code API                │
└──────────────────────┬──────────────────────────────────────┘
                       │ postMessage API
┌──────────────────────▼──────────────────────────────────────┐
│                    Webview (React App)                        │
├─────────────────────────────────────────────────────────────┤
│  store.ts (Zustand)                                         │
│  ├── editor: { chips, devices, networks }                   │
│  ├── flow: { nodes, edges } (React Flow state)              │
│  └── ui: { activeTab, sidePanelOpen }                       │
│                                                              │
│  Components                                                  │
│  ├── Editor → React Flow with DeviceNodes + NetworkEdges   │
│  ├── SidePanel → ChipsTab / DevicesTab / NetworksTab        │
│  └── PropertyEditor → dynamic form fields                   │
└─────────────────────────────────────────────────────────────┘
```

### Device Data

Bundled from `assets.ic10.dev/languages/EN/devices.json`:
- 406 devices with metadata (title, prefab, ports, logic, slots)
- Images loaded on-demand from `assets.ic10.dev/images/`
- Cached in memory after first load

### File Format

Editor reads/writes `.ic.json` matching `schemas/ic-env.schema.json`:

```json
{
  "version": 1,
  "chips": [
    { "id": 1, "file": "main.ic10" }
  ],
  "devices": [
    {
      "id": 1,
      "PrefabName": "StructureCircuitHousingCompact",
      "chip": 1,
      "ports": [{ "port": "default", "network": "base" }],
      "props": [{ "name": "Setting", "value": 100 }]
    }
  ],
  "networks": [
    { "id": "base", "type": "data" }
  ]
}
```

### VS Code Integration

#### Command Registration
- `ic10.openEditor`: Opens visual editor for active `.ic.json` file
- `ic10.openEditorWithFile`: Opens editor with pre-selected file

#### Webview Panel
- Title: "IC10 Environment Editor"
- View Type: `ic10EnvironmentEditor`
- Retains state when hidden
- Communicates via `postMessage` API

#### File Association
- Automatically offers to open editor when `.ic.json` file is opened
- Option to disable auto-open in settings

### Visual Design

- Dark theme matching VS Code
- Minimal UI with focus on functionality
- Device icons: 64x64px from assets.ic10.dev
- Network lines: 2px width, color-coded
- Side panel: 300px width, collapsible
- Canvas: infinite scroll, zoom 0.5x-2x

### Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| `Ctrl+S` | Save file |
| `Ctrl+Z` | Undo |
| `Ctrl+Shift+Z` | Redo |
| `Delete` | Remove selected |
| `Ctrl+A` | Select all |
| `Space` | Toggle side panel |
| `Scroll` | Zoom canvas |
| `Middle mouse` | Pan canvas |

## [S3] Out of Scope

- Real-time collaboration (multi-user editing)
- Device simulation/preview
- Import/export from other formats
- Custom themes
- Plugin system
- Undo/redo history persistence
- Device templates/presets
- Network validation (beyond schema)
- Auto-layout algorithms
- Device grouping/folders

## Tasks

- [x] T1: Setup project structure and build pipeline — acceptance: Vite builds React app with React Flow, loads in VS Code webview (covers: S2)
- [x] T2: Implement Zustand store with editor state — acceptance: Store manages chips, devices, networks with actions (covers: S2; depends: T1)
- [x] T3: Create React Flow Editor with custom DeviceNode — acceptance: Devices displayed as icons, draggable on canvas via React Flow (covers: S2; depends: T2)
- [x] T4: Implement device node selection and side panel — acceptance: Click device opens side panel with properties (covers: S2; depends: T3)
- [x] T5: Add NetworkEdge custom edge type — acceptance: Networks shown as colored lines between devices (covers: S2; depends: T3)
- [x] T6: Implement ChipsTab for chip management — acceptance: Add/remove/edit chips with file picker (covers: S2; depends: T4)
- [x] T7: Implement DevicesTab with device catalog — acceptance: Search/browse 406 devices, add to canvas (covers: S2; depends: T4)
- [x] T8: Implement NetworksTab for network management — acceptance: Create/edit networks with type selection (covers: S2; depends: T5)
- [x] T9: Add file I/O via VS Code API — acceptance: Open/save .ic.json files, sync with editor state (covers: S2; depends: T2)
- [x] T10: Bundle device data from assets.ic10.dev — acceptance: devices.json bundled, images load on-demand (covers: S2; depends: T1)
- [x] T11: Register VS Code commands and webview provider — acceptance: Command palette entry, webview opens on .ic.json (covers: S2; depends: T1)
- [x] T12: Add keyboard shortcuts and polish UI — acceptance: All shortcuts work, dark theme consistent (covers: S2; depends: T3-T8)
