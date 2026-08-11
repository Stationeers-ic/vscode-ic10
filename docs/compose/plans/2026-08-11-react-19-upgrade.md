# React 19 + Compiler 1.0 Upgrade Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use compose:subagent (recommended) or compose:execute to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Upgrade React from 18.x to 19.x and enable React Compiler 1.0 in the webview layer of the VS Code IC10 extension.

**Architecture:** This is a dependency version bump + Vite config change. The codebase already uses `createRoot`, has no deprecated APIs, and no `useRef()` without arguments — no source code changes needed. React Compiler 1.0 is added as a Babel plugin via `@vitejs/plugin-react`.

**Tech Stack:** React 19, React DOM 19, @types/react 19, @types/react-dom 19, babel-plugin-react-compiler 1.0.0, @xyflow/react ^12.11.2 (peer dep `react >=17`, compatible), @vitejs/plugin-react ^6.0.5, Vite 8.

## Global Constraints

- Latest stable versions: react@19.2.8, react-dom@19.2.8, @types/react@19.2.18, @types/react-dom@19.2.4, babel-plugin-react-compiler@1.0.0
- @xyflow/react ^12.11.2 has peer dep `react >=17` — already compatible with React 19
- @vitejs/plugin-react ^6.0.5 supports babel-plugin-react-compiler via its `babel.plugins` option
- Run `npm run compile` to verify TypeScript types
- Run `npm run build:webview` to verify Vite build with compiler
- Run `bun test` to verify tests pass

---

### Task 1: Update package.json dependencies

**Files:**
- Modify: `package.json` (devDependencies + dependencies)

**Interfaces:**
- Consumes: current dependency versions
- Produces: updated package.json with React 19 + React Compiler

- [ ] **Step 1: Update @types/react and @types/react-dom in devDependencies**

In `package.json`, change:
```json
"@types/react": "^18.3.31",
"@types/react-dom": "^18.3.7",
```
to:
```json
"@types/react": "^19.2.0",
"@types/react-dom": "^19.2.0",
```

- [ ] **Step 2: Add babel-plugin-react-compiler to devDependencies**

Add after `"@types/vscode"` line:
```json
"babel-plugin-react-compiler": "^1.0.0",
```

- [ ] **Step 3: Update react and react-dom in dependencies**

In `package.json`, change:
```json
"react": "^18.3.1",
"react-dom": "^18.3.1",
```
to:
```json
"react": "^19.2.0",
"react-dom": "^19.2.0",
```

- [ ] **Step 4: Commit**

```bash
git add package.json
git commit -m "chore: upgrade react 18 → 19, add react compiler"
```

---

### Task 2: Configure React Compiler in Vite

**Files:**
- Modify: `src/webview/vite.config.ts`

**Interfaces:**
- Consumes: babel-plugin-react-compiler package (installed in Task 1)
- Produces: Vite config that runs React Compiler on all React components

- [ ] **Step 1: Add compiler plugin to vite.config.ts**

Replace the entire content of `src/webview/vite.config.ts` with:

```typescript
import { resolve } from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    react({
      babel: {
        plugins: [["babel-plugin-react-compiler"]],
      },
    }),
  ],
  root: resolve(__dirname),
  base: "./",
  build: {
    outDir: resolve(__dirname, "../../out/webview"),
    emptyOutDir: true,
    sourcemap: "inline",
    minify: true,
    rollupOptions: {
      input: resolve(__dirname, "index.html"),
      output: {
        entryFileNames: "webview.js",
        assetFileNames: "assets/[name][extname]",
        inlineDynamicImports: true,
      },
    },
    watch: process.env.VITE_WATCH === "true" ? {} : undefined,
  },
  resolve: {
    alias: {
      "@": resolve(__dirname),
    },
  },
});
```

- [ ] **Step 2: Commit**

```bash
git add src/webview/vite.config.ts
git commit -m "feat: enable react compiler in vite config"
```

---

### Task 3: Install and verify

**Files:**
- Modify: `node_modules/`, `package-lock.json` (via install)

**Interfaces:**
- Consumes: updated package.json + vite.config.ts
- Produces: working build with React 19 + Compiler

- [ ] **Step 1: Install dependencies**

```bash
npm install
```

Expected: install completes without peer dependency errors.

- [ ] **Step 2: Compile TypeScript (extension code)**

```bash
npm run compile
```

Expected: no type errors.

- [ ] **Step 3: Build webview**

```bash
npm run build:webview
```

Expected: Vite build succeeds with React Compiler applied. Build output should be in `out/webview/webview.js`.

- [ ] **Step 4: Run tests**

```bash
bun test
```

Expected: all tests pass.

- [ ] **Step 5: Commit lockfile**

```bash
git add package-lock.json
git commit -m "chore: install react 19 + compiler dependencies"
```
