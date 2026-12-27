import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const webviewDir = join(import.meta.dir, "../src/webview");
const appCss = readFileSync(join(webviewDir, "App.css"), "utf8");
const sidePanelCss = readFileSync(join(webviewDir, "components/SidePanel.css"), "utf8");
const sidePanelTsx = readFileSync(join(webviewDir, "components/SidePanel.tsx"), "utf8");

describe("webview sidebar layout", () => {
  it("uses one width for the sidebar and its open collapse handle", () => {
    expect(appCss).toContain("--side-panel-width: 320px;");
    expect(appCss).toMatch(/\.app__toggle-btn--open\s*\{[^}]*right:\s*var\(--side-panel-width\);/s);
    expect(sidePanelCss).toMatch(/\.panel\s*\{[^}]*width:\s*var\(--side-panel-width\);/s);
    expect(sidePanelTsx).not.toContain("style={{ width:");
  });
});
