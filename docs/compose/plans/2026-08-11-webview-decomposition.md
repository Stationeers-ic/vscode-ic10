# Webview Decomposition Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use compose:subagent (recommended) or compose:execute to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Decompose the webview into focused components, extract all inline styles to CSS files, and follow SOLID principles (SRP, OCP).

**Architecture:** Each component gets a single responsibility. Inline styles move to CSS files. Large components are split into sub-components. The `styles.ts` CSSProperties object approach is replaced with CSS classes.

**Tech Stack:** React, TypeScript, CSS (no CSS modules — plain CSS with BEM-like naming), @xyflow/react, zustand

## File Structure

### New Files
```
src/webview/components/
├── ContextMenu.tsx          — extracted from Editor.tsx
├── ContextMenu.css
├── EmptyState.tsx           — reusable empty state component
├── EmptyState.css
├── NetworkDetails.tsx       — extracted from SidePanel.tsx
├── NetworkDetails.css
├── DeviceCatalog.tsx        — extracted from DevicesTab.tsx
├── DeviceCatalog.css
├── PortsTab.tsx             — extracted from PropertyEditor.tsx
├── PropsTab.tsx             — extracted from PropertyEditor.tsx
├── SlotsTab.tsx             — extracted from PropertyEditor.tsx
├── PropertyEditor.css       — styles for PortsTab, PropsTab, SlotsTab
├── TabBar.tsx               — reusable tab bar component
├── TabBar.css
├── Editor.css               — editor-specific styles
├── SidePanel.css            — panel layout styles
├── ChipsTab.css             — chip card styles
├── DevicesTab.css           — device list styles
├── NetworksTab.css          — network list styles
```

### Modified Files
```
src/webview/components/Editor.tsx          — remove ContextMenu, EmptyState, simplify
src/webview/components/SidePanel.tsx       — remove NetworkDetails, use TabBar
src/webview/components/DevicesTab.tsx      — remove DeviceCatalog, use extracted component
src/webview/components/PropertyEditor.tsx  — remove PortsTab/PropsTab/SlotsTab, use extracted components
src/webview/components/ChipsTab.tsx        — use CSS classes
src/webview/components/NetworksTab.tsx     — use CSS classes
src/webview/styles.ts                      — remove styles now in CSS
```

---

## Global Constraints

- BEM-like CSS naming: `block__element--modifier`
- All colors use VS Code CSS variables (`var(--vscode-...)`)
- No CSS modules — plain CSS files imported directly
- Components must be pure functions (no side effects in render)
- Store access via `useEditorStore` hooks only
- Biome formatting: 2 spaces, double quotes, 120 char line width

---

### Task 1: Create EmptyState component + CSS

**Files:**
- Create: `src/webview/components/EmptyState.tsx`
- Create: `src/webview/components/EmptyState.css`

**Interfaces:**
- Consumes: none (standalone)
- Produces: `<EmptyState icon=" " title="..." description="..." />`

- [ ] **Step 1: Create EmptyState.css**

```css
.empty-state {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  text-align: center;
  color: var(--vscode-descriptionForeground);
  pointer-events: none;
}

.empty-state__icon {
  font-size: 48px;
  margin-bottom: 16px;
  opacity: 0.3;
}

.empty-state__title {
  font-size: 16px;
  margin-bottom: 8px;
  color: var(--vscode-foreground);
}

.empty-state__description {
  font-size: 12px;
}
```

- [ ] **Step 2: Create EmptyState.tsx**

```tsx
import "./EmptyState.css";

interface EmptyStateProps {
  icon?: string;
  title: string;
  description?: string;
}

export function EmptyState({ icon, title, description }: EmptyStateProps) {
  return (
    <div className="empty-state">
      {icon && <div className="empty-state__icon">{icon}</div>}
      <div className="empty-state__title">{title}</div>
      {description && <div className="empty-state__description">{description}</div>}
    </div>
  );
}
```

- [ ] **Step 3: Commit**

```bash
git add src/webview/components/EmptyState.tsx src/webview/components/EmptyState.css
git commit -m "refactor(webview): extract EmptyState component with CSS"
```

---

### Task 2: Create ContextMenu component + CSS

**Files:**
- Create: `src/webview/components/ContextMenu.tsx`
- Create: `src/webview/components/ContextMenu.css`

**Interfaces:**
- Consumes: `ContextMenu` interface (x, y, type, id), callbacks for select/delete
- Produces: `<ContextMenu x={...} y={...} type={...} onSelect={...} onDelete={...} onClose={...} />`

- [ ] **Step 1: Create ContextMenu.css**

```css
.context-menu {
  position: fixed;
  background-color: var(--vscode-editorWidget-background);
  border: 1px solid var(--vscode-widget-border);
  border-radius: 4px;
  padding: 4px 0;
  min-width: 150px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
  z-index: 1000;
}

.context-menu__item {
  width: 100%;
  padding: 6px 12px;
  background: none;
  border: none;
  text-align: left;
  cursor: pointer;
  color: var(--vscode-foreground);
  font-size: 12px;
}

.context-menu__item:hover {
  background-color: var(--vscode-list-hoverBackground);
}

.context-menu__item--danger {
  color: var(--vscode-errorForeground);
}
```

- [ ] **Step 2: Create ContextMenu.tsx**

```tsx
import { useEffect } from "react";
import "./ContextMenu.css";

interface ContextMenuProps {
  x: number;
  y: number;
  type: "node" | "edge";
  onSelect: () => void;
  onDelete: () => void;
  onClose: () => void;
}

export function ContextMenu({ x, y, type, onSelect, onDelete, onClose }: ContextMenuProps) {
  useEffect(() => {
    const handleClick = () => onClose();
    window.addEventListener("click", handleClick);
    return () => window.removeEventListener("click", handleClick);
  }, [onClose]);

  const selectLabel = type === "node" ? "Edit Properties" : "Edit Network";
  const deleteLabel = type === "node" ? "Delete Device" : "Disconnect";

  return (
    <div className="context-menu" style={{ left: x, top: y }}>
      <button type="button" className="context-menu__item" onClick={onSelect}>
        {selectLabel}
      </button>
      <button
        type="button"
        className="context-menu__item context-menu__item--danger"
        onClick={onDelete}
      >
        {deleteLabel}
      </button>
    </div>
  );
}
```

- [ ] **Step 3: Commit**

```bash
git add src/webview/components/ContextMenu.tsx src/webview/components/ContextMenu.css
git commit -m "refactor(webview): extract ContextMenu component with CSS"
```

---

### Task 3: Create TabBar component + CSS

**Files:**
- Create: `src/webview/components/TabBar.tsx`
- Create: `src/webview/components/TabBar.css`

**Interfaces:**
- Consumes: tabs array, activeTab, onTabChange callback
- Produces: `<TabBar tabs={[{id, label}]} activeTab={...} onChange={...} />`

- [ ] **Step 1: Create TabBar.css**

```css
.tab-bar {
  display: flex;
  border-bottom: 1px solid var(--vscode-widget-border);
}

.tab-bar__tab {
  flex: 1;
  padding: 8px;
  background: transparent;
  border: none;
  border-bottom: 2px solid transparent;
  color: var(--vscode-foreground);
  cursor: pointer;
  font-size: 12px;
  font-weight: 400;
}

.tab-bar__tab--active {
  background: var(--vscode-tab-activeBackground);
  border-bottom: 2px solid var(--vscode-focusBorder);
  color: var(--vscode-tab-activeForeground);
  font-weight: 600;
}
```

- [ ] **Step 2: Create TabBar.tsx**

```tsx
import "./TabBar.css";

interface Tab {
  id: string;
  label: string;
}

interface TabBarProps {
  tabs: Tab[];
  activeTab: string;
  onChange: (tabId: string) => void;
}

export function TabBar({ tabs, activeTab, onChange }: TabBarProps) {
  return (
    <div className="tab-bar">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          className={`tab-bar__tab${activeTab === tab.id ? " tab-bar__tab--active" : ""}`}
          onClick={() => onChange(tab.id)}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
```

- [ ] **Step 3: Commit**

```bash
git add src/webview/components/TabBar.tsx src/webview/components/TabBar.css
git commit -m "refactor(webview): extract reusable TabBar component with CSS"
```

---

### Task 4: Create NetworkDetails component + CSS

**Files:**
- Create: `src/webview/components/NetworkDetails.tsx`
- Modify: `src/webview/components/SidePanel.css` (create)

**Interfaces:**
- Consumes: `networkId: string`
- Produces: `<NetworkDetails networkId="network1" />`

- [ ] **Step 1: Create SidePanel.css (panel + network details)**

```css
.panel {
  height: 100%;
  border-left: 1px solid var(--vscode-widget-border);
  background-color: var(--vscode-editorWidget-background);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.panel__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px;
  border-bottom: 1px solid var(--vscode-widget-border);
}

.panel__header-left {
  display: flex;
  align-items: center;
  gap: 8px;
}

.panel__title {
  font-weight: 600;
}

.panel__content {
  flex: 1;
  overflow: auto;
  padding: 12px;
}

.panel__icon-btn {
  background: none;
  border: none;
  color: var(--vscode-foreground);
  cursor: pointer;
  padding: 4px;
  font-size: 14px;
}

/* Network details */
.network-details {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.network-details__field-label {
  font-size: 11px;
  color: var(--vscode-descriptionForeground);
  display: block;
  margin-bottom: 4px;
}

.network-details__type-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.network-details__type-dot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
}

.network-details__devices-header {
  font-size: 11px;
  color: var(--vscode-descriptionForeground);
  display: block;
  margin-bottom: 4px;
}

.network-details__device-btn {
  display: block;
  width: 100%;
  padding: 6px 8px;
  border: 1px solid var(--vscode-widget-border);
  border-radius: 4px;
  background-color: var(--vscode-editor-background);
  cursor: pointer;
  text-align: left;
  color: var(--vscode-foreground);
  font-size: 11px;
}

.network-details__device-btn:hover {
  background-color: var(--vscode-list-hoverBackground);
}

.network-details__device-name {
  font-weight: 600;
}

.network-details__device-id {
  font-size: 11px;
  color: var(--vscode-descriptionForeground);
}
```

- [ ] **Step 2: Create NetworkDetails.tsx**

```tsx
import { NETWORK_TYPES } from "../constants";
import { useEditorStore } from "../store";
import "./SidePanel.css";

interface NetworkDetailsProps {
  networkId: string;
}

export function NetworkDetails({ networkId }: NetworkDetailsProps) {
  const builder = useEditorStore((s) => s.builder);
  const _version = useEditorStore((s) => s.version);
  const updateNetwork = useEditorStore((s) => s.updateNetwork);
  const removeNetwork = useEditorStore((s) => s.removeNetwork);

  const network = builder.Networks.get(networkId);
  const connectedDevices = network ? Array.from(network.devices) : [];

  if (!network) {
    return <div style={{ color: "var(--vscode-descriptionForeground)" }}>Network not found</div>;
  }

  const typeInfo = NETWORK_TYPES.find((t) => t.value === network.type) || NETWORK_TYPES[0];

  return (
    <div className="network-details">
      <div>
        <label htmlFor="network-id" className="network-details__field-label">
          Network ID:
        </label>
        <input
          id="network-id"
          type="text"
          value={network.id}
          onChange={(e) => updateNetwork(network.id, { id: e.target.value })}
          className="text-input"
        />
      </div>

      <div>
        <label htmlFor="network-type" className="network-details__field-label">
          Type:
        </label>
        <div className="network-details__type-row">
          <div
            className="network-details__type-dot"
            style={{ backgroundColor: typeInfo.color }}
          />
          <select
            id="network-type"
            value={network.type}
            onChange={(e) => updateNetwork(network.id, { type: e.target.value })}
            className="select-input"
            style={{ flex: 1 }}
          >
            {NETWORK_TYPES.map((type) => (
              <option key={type.value} value={type.value}>
                {type.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <span className="network-details__devices-header">
          Connected Devices ({connectedDevices.length}):
        </span>
        {connectedDevices.length === 0 ? (
          <div className="network-details__field-label" style={{ padding: "8px" }}>
            No devices connected
          </div>
        ) : (
          <div className="flex-col-gap-sm">
            {connectedDevices.map((device) => (
              <button
                key={device.id}
                type="button"
                className="network-details__device-btn"
                onClick={() => useEditorStore.getState().setSelectedNode(`device-${device.id}`)}
              >
                <div className="network-details__device-name">{device.rawData.PrefabName}</div>
                <div className="network-details__device-id">ID: {device.id}</div>
              </button>
            ))}
          </div>
        )}
      </div>

      <button
        type="button"
        className="btn-danger"
        onClick={() => {
          removeNetwork(network.id);
          useEditorStore.getState().setSelectedNode(null);
        }}
      >
        Delete Network
      </button>
    </div>
  );
}
```

- [ ] **Step 3: Commit**

```bash
git add src/webview/components/NetworkDetails.tsx src/webview/components/SidePanel.css
git commit -m "refactor(webview): extract NetworkDetails component with CSS"
```

---

### Task 5: Update SidePanel to use TabBar, NetworkDetails, CSS classes

**Files:**
- Modify: `src/webview/components/SidePanel.tsx`

**Interfaces:**
- Consumes: TabBar, NetworkDetails components
- Produces: same public API, cleaner internals

- [ ] **Step 1: Rewrite SidePanel.tsx**

Remove inline styles, use CSS classes from SidePanel.css, use TabBar and NetworkDetails components. The `renderHeader` helper becomes part of the JSX directly.

Key changes:
- Replace `s.panelContainer` with `className="panel"`
- Replace `s.panelHeader` with `className="panel__header"`
- Replace `s.iconButton` with `className="panel__icon-btn"`
- Replace `s.sectionTitle` with `className="panel__title"`
- Replace `s.tabBar` with `<TabBar>` component
- Replace inline `<NetworkDetails>` with imported component
- Remove `import * as s from "../styles"`
- Add `import "./SidePanel.css"`

- [ ] **Step 2: Verify compilation**

Run: `npm run compile`
Expected: PASS

- [ ] **Step 3: Commit**

```bash
git add src/webview/components/SidePanel.tsx
git commit -m "refactor(webview): update SidePanel to use CSS classes and extracted components"
```

---

### Task 6: Create PortsTab, PropsTab, SlotsTab + PropertyEditor.css

**Files:**
- Create: `src/webview/components/PortsTab.tsx`
- Create: `src/webview/components/PropsTab.tsx`
- Create: `src/webview/components/SlotsTab.tsx`
- Create: `src/webview/components/PropertyEditor.css`

**Interfaces:**
- Consumes: device, builder, version, rawData, etc.
- Produces: `<PortsTab />`, `<PropsTab />`, `<SlotsTab />`

- [ ] **Step 1: Create PropertyEditor.css**

```css
/* Property editor shared styles */
.property-editor {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.property-editor__header {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px;
  border-bottom: 1px solid var(--vscode-widget-border);
}

.property-editor__header-img {
  width: 48px;
  height: 48px;
  object-fit: contain;
  background-color: var(--vscode-editor-background);
  border-radius: 4px;
  padding: 4px;
}

.property-editor__header-title {
  font-weight: 600;
  font-size: 14px;
}

.property-editor__header-subtitle {
  font-size: 11px;
  color: var(--vscode-descriptionForeground);
}

.property-editor__header-stats {
  font-size: 10px;
  color: var(--vscode-descriptionForeground);
  margin-top: 2px;
}

.property-editor__content {
  flex: 1;
  overflow: auto;
  padding: 12px;
}

.property-editor__footer {
  padding: 8px 12px;
  border-top: 1px solid var(--vscode-widget-border);
  font-size: 10px;
  color: var(--vscode-descriptionForeground);
}

/* Tab content shared */
.tab-content {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.tab-content__hint {
  font-size: 11px;
  color: var(--vscode-descriptionForeground);
  margin-bottom: 8px;
}

.tab-content__empty {
  font-size: 11px;
  color: var(--vscode-descriptionForeground);
  text-align: center;
  padding: 20px;
}

/* Property/item card */
.prop-card {
  padding: 8px;
  border: 1px solid var(--vscode-widget-border);
  border-radius: 4px;
  background-color: var(--vscode-editor-background);
}

.prop-card__header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 4px;
}

.prop-card__name {
  font-weight: 600;
  font-size: 12px;
}

.prop-card__meta {
  font-size: 9px;
  color: var(--vscode-descriptionForeground);
}

.prop-card__badge {
  font-size: 9px;
  padding: 1px 4px;
  background-color: var(--vscode-terminal-ansiGreen);
  color: #fff;
  border-radius: 2px;
}

.prop-card--readonly {
  opacity: 0.6;
}

/* Number input for props */
.prop-card__number-input {
  width: 100%;
  padding: 4px 8px;
  background-color: var(--vscode-input-background);
  color: var(--vscode-input-foreground);
  border: 1px solid var(--vscode-input-border);
  border-radius: 2px;
  font-size: 11px;
}

.prop-card__number-input:disabled {
  opacity: 0.5;
}

/* Slot info */
.slot-card__info {
  font-size: 10px;
  color: var(--vscode-descriptionForeground);
  margin-top: 2px;
}
```

- [ ] **Step 2: Create PortsTab.tsx**

Extract from PropertyEditor.tsx. Use CSS classes from PropertyEditor.css. Accept props: `device`, `fixedPorts`, `portNetworkMap`, `builder`, `version`.

- [ ] **Step 3: Create PropsTab.tsx**

Extract from PropertyEditor.tsx. Use CSS classes. Accept props: `device`, `rawData`, `currentProps`.

- [ ] **Step 4: Create SlotsTab.tsx**

Extract from PropertyEditor.tsx. Use CSS classes. Accept props: `rawData`, `currentSlots`.

- [ ] **Step 5: Update PropertyEditor.tsx to import extracted tabs**

Remove inline tab implementations, import PortsTab/PropsTab/SlotsTab. Remove inline styles, use CSS classes.

- [ ] **Step 6: Verify compilation**

Run: `npm run compile`
Expected: PASS

- [ ] **Step 7: Commit**

```bash
git add src/webview/components/PortsTab.tsx src/webview/components/PropsTab.tsx \
        src/webview/components/SlotsTab.tsx src/webview/components/PropertyEditor.css \
        src/webview/components/PropertyEditor.tsx
git commit -m "refactor(webview): extract PortsTab/PropsTab/SlotsTab with CSS"
```

---

### Task 7: Create DeviceCatalog component + CSS

**Files:**
- Create: `src/webview/components/DeviceCatalog.tsx`
- Create: `src/webview/components/DeviceCatalog.css`

**Interfaces:**
- Consumes: `allDevices`, `onAddDevice` callback
- Produces: `<DeviceCatalog allDevices={...} onAddDevice={...} />`

- [ ] **Step 1: Create DeviceCatalog.css**

```css
.device-catalog {
  padding: 8px;
  border: 1px solid var(--vscode-widget-border);
  border-radius: 4px;
  background-color: var(--vscode-editor-background);
  margin-bottom: 12px;
}

.device-catalog__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-bottom: 8px;
}

.device-catalog__tag-btn {
  padding: 2px 6px;
  background-color: var(--vscode-button-secondaryBackground);
  color: var(--vscode-button-secondaryForeground);
  border: none;
  border-radius: 2px;
  cursor: pointer;
  font-size: 10px;
}

.device-catalog__tag-btn--active {
  background-color: var(--vscode-focusBorder);
  color: #fff;
}

.device-catalog__list {
  max-height: 300px;
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.device-catalog__item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px;
  background-color: transparent;
  border: 1px solid var(--vscode-widget-border);
  border-radius: 2px;
  cursor: pointer;
  text-align: left;
  font-size: 11px;
  color: var(--vscode-foreground);
  transition: background-color 0.15s;
}

.device-catalog__item:hover {
  background-color: var(--vscode-list-hoverBackground);
}

.device-catalog__item-img {
  width: 28px;
  height: 28px;
  object-fit: contain;
}

.device-catalog__item-info {
  flex: 1;
  overflow: hidden;
}

.device-catalog__item-title {
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.device-catalog__item-prefab {
  font-size: 9px;
  color: var(--vscode-descriptionForeground);
}

.device-catalog__empty {
  padding: 12px;
  text-align: center;
  font-size: 11px;
  color: var(--vscode-descriptionForeground);
}

.device-catalog__chip-badge {
  font-size: 8px;
  padding: 2px 4px;
}
```

- [ ] **Step 2: Create DeviceCatalog.tsx**

Extract the catalog section from DevicesTab.tsx. Props: `allDevices: DeviceType[]`, `onAddDevice: (item: DeviceType) => void`.

- [ ] **Step 3: Update DevicesTab.tsx to use DeviceCatalog**

Remove inline catalog rendering, import DeviceCatalog. Remove inline styles, use CSS classes.

- [ ] **Step 4: Verify compilation**

Run: `npm run compile`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/webview/components/DeviceCatalog.tsx src/webview/components/DeviceCatalog.css \
        src/webview/components/DevicesTab.tsx
git commit -m "refactor(webview): extract DeviceCatalog component with CSS"
```

---

### Task 8: Update ChipsTab to use CSS classes

**Files:**
- Create: `src/webview/components/ChipsTab.css`
- Modify: `src/webview/components/ChipsTab.tsx`

**Interfaces:**
- Same public API

- [ ] **Step 1: Create ChipsTab.css**

```css
.chips-tab__header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
}

.chips-tab__header-title {
  font-weight: 600;
}

.chips-tab__card {
  padding: 8px;
  border: 1px solid var(--vscode-widget-border);
  border-radius: 4px;
  background-color: var(--vscode-editor-background);
}

.chips-tab__card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}

.chips-tab__card-header-left {
  display: flex;
  align-items: center;
  gap: 8px;
}

.chips-tab__card-id {
  font-weight: 600;
  font-size: 12px;
}

.chips-tab__card-fields {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.chips-tab__assigned {
  margin-top: 8px;
  font-size: 10px;
  color: var(--vscode-descriptionForeground);
}

.chips-tab__assigned-btn {
  padding: 2px 4px;
  margin-top: 2px;
  font-size: 10px;
  background-color: var(--vscode-editorWidget-background);
  text-align: left;
}
```

- [ ] **Step 2: Update ChipsTab.tsx**

Replace all `s.xxx` references with CSS class names. Remove `import * as s from "../styles"`.

- [ ] **Step 3: Verify compilation**

Run: `npm run compile`
Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add src/webview/components/ChipsTab.tsx src/webview/components/ChipsTab.css
git commit -m "refactor(webview): update ChipsTab to use CSS classes"
```

---

### Task 9: Update NetworksTab to use CSS classes

**Files:**
- Create: `src/webview/components/NetworksTab.css`
- Modify: `src/webview/components/NetworksTab.tsx`

- [ ] **Step 1: Create NetworksTab.css**

```css
.networks-tab__header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
}

.networks-tab__header-title {
  font-weight: 600;
}

.networks-tab__item {
  display: block;
  width: 100%;
  padding: 8px;
  border: 1px solid var(--vscode-widget-border);
  border-radius: 4px;
  background-color: var(--vscode-editor-background);
  cursor: pointer;
  transition: background-color 0.15s;
  text-align: left;
  color: var(--vscode-foreground);
  font-size: inherit;
}

.networks-tab__item:hover {
  background-color: var(--vscode-list-hoverBackground);
}

.networks-tab__item--selected {
  border: 1px solid var(--vscode-focusBorder);
  background-color: var(--vscode-list-activeSelectionBackground);
}

.networks-tab__item-content {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
}

.networks-tab__item-info {
  flex: 1;
  overflow: hidden;
}

.networks-tab__item-header {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 4px;
}

.networks-tab__item-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  flex-shrink: 0;
}

.networks-tab__item-id {
  font-weight: 600;
  font-size: 12px;
}

.networks-tab__item-count {
  font-size: 10px;
  color: var(--vscode-descriptionForeground);
}
```

- [ ] **Step 2: Update NetworksTab.tsx**

Replace all `s.xxx` references with CSS class names. Remove `import * as s from "../styles"`.

- [ ] **Step 3: Verify compilation**

Run: `npm run compile`
Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add src/webview/components/NetworksTab.tsx src/webview/components/NetworksTab.css
git commit -m "refactor(webview): update NetworksTab to use CSS classes"
```

---

### Task 10: Update Editor.tsx — remove ContextMenu, EmptyState, add CSS

**Files:**
- Create: `src/webview/components/Editor.css`
- Modify: `src/webview/components/Editor.tsx`

**Interfaces:**
- Same public API

- [ ] **Step 1: Create Editor.css**

```css
.editor {
  flex: 1;
  height: 100%;
  position: relative;
}

.editor__controls {
  background-color: var(--vscode-editorWidget-background);
  border: 1px solid var(--vscode-editorWidget-border);
}

.editor__minimap {
  background-color: var(--vscode-editorWidget-background);
  border: 1px solid var(--vscode-editorWidget-border);
}
```

- [ ] **Step 2: Update Editor.tsx**

- Remove inline ContextMenu JSX — use `<ContextMenu>` component
- Remove inline empty state JSX — use `<EmptyState>` component
- Import ContextMenu and EmptyState
- Remove `useEffect` for context menu click handler (now in ContextMenu)
- Add `import "./Editor.css"`
- Use CSS classes for Controls/Minimap styles

- [ ] **Step 3: Verify compilation**

Run: `npm run compile`
Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add src/webview/components/Editor.tsx src/webview/components/Editor.css
git commit -m "refactor(webview): update Editor to use ContextMenu, EmptyState, CSS"
```

---

### Task 11: Update App.tsx to use CSS classes

**Files:**
- Create: `src/webview/App.css`
- Modify: `src/webview/App.tsx`

- [ ] **Step 1: Create App.css**

```css
.app {
  display: flex;
  width: 100%;
  height: 100%;
  overflow: hidden;
}

.app__toggle-btn {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  width: 20px;
  height: 40px;
  background-color: var(--vscode-editorWidget-background);
  border: 1px solid var(--vscode-widget-border);
  border-radius: 4px 0 0 4px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--vscode-foreground);
  font-size: 12px;
  z-index: 100;
  transition: right 0.2s;
}

.app__toggle-btn--open {
  right: 300px;
}

.app__toggle-btn--closed {
  right: 0;
  border-right: none;
}
```

- [ ] **Step 2: Update App.tsx**

Replace inline styles with CSS classes. Import `./App.css`.

- [ ] **Step 3: Verify compilation**

Run: `npm run compile`
Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add src/webview/App.tsx src/webview/App.css
git commit -m "refactor(webview): update App to use CSS classes"
```

---

### Task 12: Add shared utility CSS classes to styles.css

**Files:**
- Modify: `src/webview/styles.css`

Add shared utility classes that multiple components use:

```css
/* Shared utility classes */
.text-input {
  width: 100%;
  padding: 6px 8px;
  background-color: var(--vscode-input-background);
  color: var(--vscode-input-foreground);
  border: 1px solid var(--vscode-input-border);
  border-radius: 2px;
  font-size: 12px;
}

.select-input {
  width: 100%;
  padding: 4px 8px;
  background-color: var(--vscode-input-background);
  color: var(--vscode-input-foreground);
  border: 1px solid var(--vscode-input-border);
  border-radius: 2px;
  font-size: 11px;
}

.btn-add {
  padding: 4px 8px;
  background-color: var(--vscode-button-background);
  color: var(--vscode-button-foreground);
  border: none;
  border-radius: 2px;
  cursor: pointer;
  font-size: 12px;
}

.btn-add--secondary {
  background-color: var(--vscode-button-secondaryBackground);
  color: var(--vscode-button-secondaryForeground);
  border: 1px solid var(--vscode-button-secondaryBorder);
}

.btn-delete {
  background: none;
  border: none;
  color: var(--vscode-errorForeground);
  cursor: pointer;
  padding: 2px 6px;
  font-size: 12px;
  opacity: 0.6;
}

.btn-danger {
  padding: 8px;
  background-color: var(--vscode-errorForeground);
  color: var(--vscode-editor-background);
  border: none;
  border-radius: 2px;
  cursor: pointer;
  font-size: 12px;
  font-weight: 600;
}

.flex-col {
  display: flex;
  flex-direction: column;
}

.flex-col-gap {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.flex-col-gap-sm {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
}

.badge {
  font-size: 9px;
  padding: 1px 4px;
  background-color: var(--vscode-terminal-ansiGreen);
  color: #fff;
  border-radius: 2px;
}
```

- [ ] **Step 1: Add utility classes to styles.css**

- [ ] **Step 2: Verify all components compile**

Run: `npm run compile`
Expected: PASS

- [ ] **Step 3: Commit**

```bash
git add src/webview/styles.css
git commit -m "refactor(webview): add shared utility CSS classes"
```

---

### Task 13: Clean up styles.ts — remove migrated styles

**Files:**
- Modify: `src/webview/styles.ts`

Remove style objects that are now CSS classes. Keep only styles that are genuinely dynamic (computed at runtime).

- [ ] **Step 1: Remove migrated styles from styles.ts**

Remove: `panelContainer`, `panelHeader`, `iconButton`, `addButton`, `deleteButton`, `dangerButton`, `textInput`, `selectInput`, `tabBar`, `tabButton`, `tabButtonActive`, `listItem`, `listItemSelected`, `card`, `label`, `sectionTitle`, `emptyState`, `badge`, `sectionHeader`, `flexColumn`, `flexColumnGap`, `flexColumnGapSmall`.

If the file becomes empty, delete it entirely.

- [ ] **Step 2: Verify no remaining imports of removed styles**

Run: `grep -r "from.*styles" src/webview/`
Expected: No matches (or only remaining valid imports)

- [ ] **Step 3: Verify compilation**

Run: `npm run compile`
Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add src/webview/styles.ts
git commit -m "refactor(webview): remove styles.ts (migrated to CSS)"
```

---

### Task 14: Full verification

- [ ] **Step 1: Compile TypeScript**

Run: `npm run compile`
Expected: PASS

- [ ] **Step 2: Build webview**

Run: `npm run build:webview`
Expected: PASS

- [ ] **Step 3: Run tests**

Run: `bun test`
Expected: PASS

- [ ] **Step 4: Lint and format**

Run: `bun run fix`
Expected: PASS

- [ ] **Step 5: Final commit if needed**

```bash
git add -A
git commit -m "refactor(webview): complete decomposition with SOLID principles"
```
