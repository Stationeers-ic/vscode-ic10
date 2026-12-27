export const styles = `
:root {
  --bg: var(--vscode-editor-background);
  --fg: var(--vscode-editor-foreground);
  --accent: var(--vscode-textLink-foreground);
  --accent-hover: var(--vscode-textLink-activeForeground);
  --border: var(--vscode-panel-border);
  --card-bg: var(--vscode-editor-inactiveSelectionBackground);
  --code-bg: var(--vscode-textCodeBlock-background);
  --badge-bg: var(--vscode-badge-background);
  --badge-fg: var(--vscode-badge-foreground);
}
* { box-sizing: border-box; margin: 0; padding: 0; }
body {
  font-family: var(--vscode-font-family, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif);
  color: var(--fg);
  background: var(--bg);
  line-height: 1.6;
  padding: 32px 48px;
  max-width: 900px;
}
h1 {
  font-size: 2em;
  margin-bottom: 8px;
  display: flex;
  align-items: center;
  gap: 12px;
}
h1 .version {
  font-size: 0.45em;
  background: var(--badge-bg);
  color: var(--badge-fg);
  padding: 2px 8px;
  border-radius: 4px;
  font-weight: normal;
}
.subtitle {
  color: var(--fg);
  opacity: 0.7;
  margin-bottom: 32px;
  font-size: 1.1em;
}
h2 {
  font-size: 1.3em;
  margin: 32px 0 16px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--border);
}
h3 {
  font-size: 1.05em;
  margin: 20px 0 8px;
  color: var(--accent);
}
p { margin: 8px 0; }
a { color: var(--accent); text-decoration: none; }
a:hover { color: var(--accent-hover); text-decoration: underline; }
code {
  background: var(--code-bg);
  padding: 1px 5px;
  border-radius: 3px;
  font-size: 0.9em;
}
pre {
  background: var(--code-bg);
  padding: 16px;
  border-radius: 6px;
  overflow-x: auto;
  margin: 12px 0;
  font-size: 0.9em;
  line-height: 1.5;
}
pre code { background: none; padding: 0; }
.card {
  background: var(--card-bg);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 20px;
  margin: 16px 0;
}
.card h3 { margin-top: 0; }
.grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
  margin: 16px 0;
}
.feature {
  display: flex;
  gap: 8px;
  align-items: flex-start;
  margin: 8px 0;
}
.feature .icon {
  font-size: 1.2em;
  min-width: 24px;
  text-align: center;
}
.kbd {
  background: var(--card-bg);
  border: 1px solid var(--border);
  border-radius: 3px;
  padding: 1px 6px;
  font-size: 0.85em;
  font-family: monospace;
}
table {
  width: 100%;
  border-collapse: collapse;
  margin: 12px 0;
}
th, td {
  text-align: left;
  padding: 8px 12px;
  border-bottom: 1px solid var(--border);
}
th { font-weight: 600; opacity: 0.8; }
.steps {
  counter-reset: step;
  list-style: none;
  padding: 0;
}
.steps li {
  counter-increment: step;
  margin: 12px 0;
  padding-left: 36px;
  position: relative;
}
.steps li::before {
  content: counter(step);
  position: absolute;
  left: 0;
  background: var(--accent);
  color: var(--bg);
  width: 24px;
  height: 24px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.8em;
  font-weight: bold;
}
.section-icon { margin-right: 8px; }
.guide-badge {
  display: inline-block;
  margin-left: 10px;
  padding: 1px 8px;
  border: 1px solid currentColor;
  border-radius: 999px;
  font-size: 0.55em;
  font-weight: 600;
  line-height: 1.6;
  vertical-align: middle;
}
.guide-badge--new { color: var(--vscode-charts-green); }
.guide-badge--updated { color: var(--vscode-charts-blue); }
.guide-tab-input {
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
}
.guide-tab-list {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin: 0 0 24px;
  border-bottom: 1px solid var(--border);
}
.guide-tab {
  padding: 10px 18px;
  border: 1px solid transparent;
  border-bottom: 0;
  border-radius: 6px 6px 0 0;
  color: var(--fg);
  cursor: pointer;
  user-select: none;
}
.guide-tab:hover { color: var(--accent-hover); }
.guide-panel { display: none; }
#guide-tab-ic10:checked ~ .guide-panel--ic10,
#guide-tab-plugin-development:checked ~ .guide-panel--plugin-development,
#guide-tab-icx:checked ~ .guide-panel--icx,
#guide-tab-ic10-specification:checked ~ .guide-panel--ic10-specification,
#guide-tab-changelog:checked ~ .guide-panel--changelog { display: block; }
#guide-tab-ic10:checked ~ .guide-tab-list #guide-tab-label-ic10,
#guide-tab-plugin-development:checked ~ .guide-tab-list #guide-tab-label-plugin-development,
#guide-tab-icx:checked ~ .guide-tab-list #guide-tab-label-icx,
#guide-tab-ic10-specification:checked ~ .guide-tab-list #guide-tab-label-ic10-specification,
#guide-tab-changelog:checked ~ .guide-tab-list #guide-tab-label-changelog {
  background: var(--code-bg);
  border-color: var(--border);
  color: var(--accent);
  font-weight: 600;
}
#guide-tab-ic10:focus-visible ~ .guide-tab-list #guide-tab-label-ic10,
#guide-tab-plugin-development:focus-visible ~ .guide-tab-list #guide-tab-label-plugin-development,
#guide-tab-icx:focus-visible ~ .guide-tab-list #guide-tab-label-icx,
#guide-tab-ic10-specification:focus-visible ~ .guide-tab-list #guide-tab-label-ic10-specification,
#guide-tab-changelog:focus-visible ~ .guide-tab-list #guide-tab-label-changelog {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
`;
