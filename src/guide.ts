// IC10 Guide - welcome page and documentation webview with i18n
import * as vscode from "vscode";
import { ensureI18n, t } from "./i18n";

const GUIDE_VIEW_TYPE = "ic10Guide";

let currentPanel: vscode.WebviewPanel | undefined;

// Show the guide panel
export function showGuide(context: vscode.ExtensionContext): void {
  if (currentPanel) {
    currentPanel.reveal(vscode.ViewColumn.One);
    return;
  }

  currentPanel = vscode.window.createWebviewPanel(GUIDE_VIEW_TYPE, "IC10 Guide", vscode.ViewColumn.One, {
    enableScripts: false,
    retainContextWhenHidden: true,
  });

  ensureI18n().then(() => {
    if (currentPanel) {
      currentPanel.webview.html = buildGuideHtml();
    }
  });

  currentPanel.onDidDispose(
    () => {
      currentPanel = undefined;
    },
    null,
    context.subscriptions,
  );
}

// Show guide on first install
export function maybeShowGuideOnInstall(context: vscode.ExtensionContext): void {
  const key = "ic10.guideShown";
  const shown = context.globalState.get<boolean>(key);
  if (!shown) {
    context.globalState.update(key, true);
    setTimeout(() => showGuide(context), 2000);
  }
}

function buildGuideHtml(): string {
  const s = t;

  return `<!DOCTYPE html>
<html lang="${vscode.env.language || "en"}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${s("title")}</title>
  <style>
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
  </style>
</head>
<body>

<h1>${s("title")} <span class="version">v3.0</span></h1>
<p class="subtitle">${s("subtitle")}</p>

<h2><span class="section-icon"> </span>${s("quickStart")}</h2>
<ol class="steps">
  <li><strong>${s("quickStartStep1")}</strong> — ${s("quickStartStep1desc")}</li>
  <li><strong>${s("quickStartStep2")}</strong> — ${s("quickStartStep2desc")}
    <pre><code>alias Sensor d0
alias Light d1

main:
    l r0 Sensor Temperature
    s Light Setting r0
    yield
    j main</code></pre>
  </li>
  <li><strong>${s("quickStartStep3")}</strong> — ${s("quickStartStep3desc")}</li>
  <li><strong>${s("quickStartStep4")}</strong> — ${s("quickStartStep4desc")}</li>
</ol>

<h2><span class="section-icon">⚡</span>${s("features")}</h2>
<div class="grid">
  <div class="card">
    <h3>${s("featureHighlighting")}</h3>
    <p>${s("featureHighlightingDesc")}</p>
  </div>
  <div class="card">
    <h3>${s("featureLinting")}</h3>
    <p>${s("featureLintingDesc")}</p>
  </div>
  <div class="card">
    <h3>${s("featureCompletion")}</h3>
    <p>${s("featureCompletionDesc")}</p>
  </div>
  <div class="card">
    <h3>${s("featureDebugger")}</h3>
    <p>${s("featureDebuggerDesc")}</p>
  </div>
  <div class="card" style="grid-column: 1 / -1;">
    <h3>${s("featureVisualEditor")}</h3>
    <p>${s("featureVisualEditorDesc")}</p>
  </div>
</div>

<h2><span class="section-icon"> </span>${s("navTitle")}</h2>
<div class="card">
  <div class="feature"><span class="icon"> </span><div><strong>${s("navDef")}</strong> — ${s("navDefDesc")}</div></div>
  <div class="feature"><span class="icon"> </span><div><strong>${s("navRefs")}</strong> — ${s("navRefsDesc")}</div></div>
  <div class="feature"><span class="icon"> </span><div><strong>${s("navRename")}</strong> — ${s("navRenameDesc")}</div></div>
  <div class="feature"><span class="icon"> </span><div><strong>${s("navSymbols")}</strong> — ${s("navSymbolsDesc")}</div></div>
  <div class="feature"><span class="icon"> </span><div><strong>${s("navFormat")}</strong> — ${s("navFormatDesc")}</div></div>
  <div class="feature"><span class="icon"> </span><div><strong>${s("navActions")}</strong> — ${s("navActionsDesc")}</div></div>
</div>

<h2><span class="section-icon"> ️</span>${s("statusBarTitle")}</h2>
<p>${s("statusBarDesc")}</p>

<h2><span class="section-icon">⚠️</span>${s("warningsChannelTitle")}</h2>
<p>${s("warningsChannelDesc")}</p>

<h2><span class="section-icon"> </span>${s("hoverTitle")}</h2>
<p>${s("hoverDesc")}</p>
<table>
  <tr><th>${s("colElement")}</th><th>${s("colShows")}</th></tr>
  <tr><td><code>add</code>, <code>l</code>, <code>s</code>...</td><td>${s("hoverInstrVal")}</td></tr>
  <tr><td><code>Sensor</code></td><td>${s("hoverAliasVal")}</td></tr>
  <tr><td><code>Temperature</code></td><td>${s("hoverPropVal")}</td></tr>
  <tr><td><code>HASH("...")</code></td><td>${s("hoverConstVal")}</td></tr>
  <tr><td><code>r0</code>..r<code>r17</code></td><td>${s("hoverRegVal")}</td></tr>
  <tr><td><code>MAX_TEMP</code></td><td>${s("hoverDefineVal")}</td></tr>
  <tr><td><code>main</code></td><td>${s("hoverLabelVal")}</td></tr>
</table>

<h2><span class="section-icon"> </span>${s("completionTitle")}</h2>
<p>${s("completionDesc")}</p>
<table>
  <tr><th>${s("colInstr")}</th><th>${s("colArg1")}</th><th>${s("colArg2")}</th><th>${s("colArg3")}</th></tr>
  <tr><td><code>s</code></td><td>${s("argDevices")}</td><td>LogicType (Setting, On...)</td><td>${s("argNumbers")}</td></tr>
  <tr><td><code>l</code></td><td>${s("argRegisters")}</td><td>${s("argDevice")}</td><td>LogicType</td></tr>
  <tr><td><code>add</code></td><td>${s("argRegisters")}</td><td>${s("argRegisterOrDevice")}</td><td>${s("argRegisterOrDevice")}</td></tr>
  <tr><td><code>j</code></td><td>${s("argLabels")}</td><td>—</td><td>—</td></tr>
  <tr><td><code>alias</code></td><td>${s("argName")}</td><td>${s("argRegisterDevice")}</td><td>—</td></tr>
</table>

<h2><span class="section-icon"> </span>${s("envTitle")}</h2>
<p>${s("envDesc")}</p>
<pre><code>{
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
}</code></pre>
<p>${s("envGenerate")}</p>

<h2><span class="section-icon"> ️</span>${s("visualEditorTitle")}</h2>
<p>${s("visualEditorDesc")}</p>
<p>${s("visualEditorSwitch")}</p>

<h3>${s("sidePanelTabs")}</h3>
<table>
  <tr><th>${s("colTab")}</th><th>${s("colDescription")}</th></tr>
  <tr><td><strong>${s("visualEditorTabChips")}</strong></td><td>${s("visualEditorTabChipsDesc")}</td></tr>
  <tr><td><strong>${s("visualEditorTabDevices")}</strong></td><td>${s("visualEditorTabDevicesDesc")}</td></tr>
  <tr><td><strong>${s("visualEditorTabNetworks")}</strong></td><td>${s("visualEditorTabNetworksDesc")}</td></tr>
</table>

<h3>${s("visualEditorFeatures")}</h3>
<table>
  <tr><th>${s("colFeature")}</th><th>${s("colDescription")}</th></tr>
  <tr><td>${s("visualEditorFeatureCanvas")}</td><td>${s("visualEditorFeatureCanvasDesc")}</td></tr>
  <tr><td>${s("visualEditorFeaturePorts")}</td><td>${s("visualEditorFeaturePortsDesc")}</td></tr>
  <tr><td>${s("visualEditorFeatureCatalog")}</td><td>${s("visualEditorFeatureCatalogDesc")}</td></tr>
  <tr><td>${s("visualEditorFeatureProps")}</td><td>${s("visualEditorFeaturePropsDesc")}</td></tr>
  <tr><td>${s("visualEditorFeatureAutoSave")}</td><td>${s("visualEditorFeatureAutoSaveDesc")}</td></tr>
</table>

<h3>${s("visualEditorNetworkTypes")}</h3>
<table>
  <tr><th>${s("colType")}</th><th>${s("colColor")}</th><th>${s("colPurpose")}</th></tr>
  <tr><td><code>data</code></td><td style="color: #22c55e;">${s("colorGreen")}</td><td>${s("purposeDataTransfer")}</td></tr>
  <tr><td><code>power</code></td><td style="color: #f91616;">${s("colorRed")}</td><td>${s("purposePowerSupply")}</td></tr>
  <tr><td><code>pipe</code></td><td style="color: #e7f222;">${s("colorYellow")}</td><td>${s("purposePipesGas")}</td></tr>
  <tr><td><code>chute</code></td><td style="color: #ffffff;">${s("colorWhite")}</td><td>${s("purposeConveyorBelts")}</td></tr>
  <tr><td><code>landing</code></td><td style="color: #eb91d2;">${s("colorPink")}</td><td>${s("purposeLandingPads")}</td></tr>
</table>

<h2><span class="section-icon"> ️</span>${s("debugTitle")}</h2>
<div class="card">
  <ol class="steps">
    <li>${s("debugStep1")}</li>
    <li>${s("debugStep2")}</li>
    <li>${s("debugStep3")}</li>
    <li>${s("debugStep4")}</li>
  </ol>
</div>
<h3>${s("debugFeatures")}</h3>
<table>
  <tr><th>${s("colFeature")}</th><th>${s("colDescription")}</th></tr>
  <tr><td>${s("debugBreakpoints")}</td><td>${s("debugBreakpointsDesc")}</td></tr>
  <tr><td>${s("debugScopes")}</td><td>${s("debugScopesDesc")}</td></tr>
  <tr><td>${s("debugConsole")}</td><td>${s("debugConsoleDesc")}</td></tr>
  <tr><td>${s("debugStep")}</td><td>${s("debugStepDesc")}</td></tr>
</table>

<h2><span class="section-icon">⚙️</span>${s("settingsTitle")}</h2>
<p>${s("settingsDesc")}</p>
<table>
  <tr><th>${s("colSetting")}</th><th>${s("colDefault")}</th><th>${s("colDescription")}</th></tr>
  <tr><td><code>ic10.linting.enabled</code></td><td><code>true</code></td><td>${s("settingLinting")}</td></tr>
  <tr><td><code>ic10.linting.severity</code></td><td><code>warning</code></td><td>${s("settingSeverity")}</td></tr>
  <tr><td><code>ic10.formatting.indentStyle</code></td><td><code>tab</code></td><td>${s("settingIndentStyle")}</td></tr>
  <tr><td><code>ic10.formatting.indentSize</code></td><td><code>4</code></td><td>${s("settingIndentSize")}</td></tr>
  <tr><td><code>ic10.completion.contextAware</code></td><td><code>true</code></td><td>${s("settingContextAware")}</td></tr>
  <tr><td><code>ic10.debug.stopOnEntry</code></td><td><code>true</code></td><td>${s("settingStopOnEntry")}</td></tr>
  <tr><td><code>ic10.editor.autoOpen</code></td><td><code>false</code></td><td>${s("settingAutoOpen")}</td></tr>
</table>

<h2><span class="section-icon"> </span>${s("commandsTitle")}</h2>
<p>${s("commandsDesc")}</p>
<table>
  <tr><th>Command</th><th>${s("colDescription")}</th></tr>
  <tr><td><code>IC10: Generate Environment</code></td><td>${s("cmdGenerateEnv")}</td></tr>
  <tr><td><code>IC10: Validate All Files</code></td><td>${s("cmdValidateAll")}</td></tr>
  <tr><td><code>IC10: Toggle Linting</code></td><td>${s("cmdToggleLinting")}</td></tr>
  <tr><td><code>IC10: Show Guide</code></td><td>${s("cmdShowGuide")}</td></tr>
  <tr><td><code>Open Visual Editor</code></td><td>${s("cmdOpenVisualEditor")}</td></tr>
  <tr><td><code>Save Environment</code></td><td>${s("cmdSaveEnvironment")}</td></tr>
  <tr><td><code>Open as JSON</code></td><td>${s("cmdOpenAsJson")}</td></tr>
</table>

<h2><span class="section-icon"> </span>${s("snippetsTitle")}</h2>
<p>${s("snippetsDesc")}</p>
<table>
  <tr><th>Prefix</th><th>${s("colDescription")}</th></tr>
  <tr><td><code>loop</code></td><td>${s("snippetLoop")}</td></tr>
  <tr><td><code>ifeq</code></td><td>${s("snippetIfeq")}</td></tr>
  <tr><td><code>ifne</code></td><td>${s("snippetIfne")}</td></tr>
  <tr><td><code>device</code></td><td>${s("snippetDevice")}</td></tr>
  <tr><td><code>set</code></td><td>${s("snippetSet")}</td></tr>
  <tr><td><code>math</code></td><td>${s("snippetMath")}</td></tr>
  <tr><td><code>compare</code></td><td>${s("snippetCompare")}</td></tr>
  <tr><td><code>hash</code></td><td>${s("snippetHash")}</td></tr>
  <tr><td><code>const</code></td><td>${s("snippetConst")}</td></tr>
  <tr><td><code>alias</code></td><td>${s("snippetAlias")}</td></tr>
  <tr><td><code>sleep</code></td><td>${s("snippetSleep")}</td></tr>
  <tr><td><code>batch</code></td><td>${s("snippetBatch")}</td></tr>
</table>

<h2><span class="section-icon"> </span>${s("linksTitle")}</h2>
<ul style="list-style: none; padding: 0;">
  <li><a href="https://stationeers-wiki.com/IC10">Stationeers IC10 Wiki</a></li>
  <li><a href="https://github.com/Traineratwot/vscode-ic10">GitHub Repository</a></li>
  <li><a href="https://marketplace.visualstudio.com/items?itemName=Traineratwot.stationeers-ic10">VS Code Marketplace</a></li>
</ul>

</body>
</html>`;
}
