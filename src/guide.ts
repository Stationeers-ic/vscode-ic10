// IC10 Guide - welcome page and documentation webview with i18n
import * as vscode from "vscode";

const GUIDE_VIEW_TYPE = "ic10Guide";

let currentPanel: vscode.WebviewPanel | undefined;

// i18n translations for the guide
type Lang = "en" | "ru";

interface GuideStrings {
  title: string;
  subtitle: string;
  quickStart: string;
  quickStartStep1: string;
  quickStartStep1desc: string;
  quickStartStep2: string;
  quickStartStep2desc: string;
  quickStartStep3: string;
  quickStartStep3desc: string;
  quickStartStep4: string;
  quickStartStep4desc: string;
  features: string;
  featureHighlighting: string;
  featureHighlightingDesc: string;
  featureLinting: string;
  featureLintingDesc: string;
  featureCompletion: string;
  featureCompletionDesc: string;
  featureDebugger: string;
  featureDebuggerDesc: string;
  navTitle: string;
  navDef: string;
  navDefDesc: string;
  navRefs: string;
  navRefsDesc: string;
  navRename: string;
  navRenameDesc: string;
  navSymbols: string;
  navSymbolsDesc: string;
  navFormat: string;
  navFormatDesc: string;
  navActions: string;
  navActionsDesc: string;
  hoverTitle: string;
  hoverDesc: string;
  hoverInstr: string;
  hoverInstrVal: string;
  hoverAlias: string;
  hoverAliasVal: string;
  hoverProp: string;
  hoverPropVal: string;
  hoverConst: string;
  hoverConstVal: string;
  hoverReg: string;
  hoverRegVal: string;
  completionTitle: string;
  completionDesc: string;
  colInstr: string;
  colArg1: string;
  colArg2: string;
  colArg3: string;
  envTitle: string;
  envDesc: string;
  envGenerate: string;
  debugTitle: string;
  debugStep1: string;
  debugStep2: string;
  debugStep3: string;
  debugStep4: string;
  debugFeatures: string;
  debugBreakpoints: string;
  debugBreakpointsDesc: string;
  debugScopes: string;
  debugScopesDesc: string;
  debugConsole: string;
  debugConsoleDesc: string;
  debugStep: string;
  debugStepDesc: string;
  settingsTitle: string;
  settingsDesc: string;
  colSetting: string;
  colDefault: string;
  colDescription: string;
  commandsTitle: string;
  commandsDesc: string;
  snippetsTitle: string;
  snippetsDesc: string;
  linksTitle: string;
  // Visual Editor
  featureVisualEditor: string;
  featureVisualEditorDesc: string;
  visualEditorTitle: string;
  visualEditorDesc: string;
  visualEditorTabChips: string;
  visualEditorTabDevices: string;
  visualEditorTabNetworks: string;
  visualEditorTabChipsDesc: string;
  visualEditorTabDevicesDesc: string;
  visualEditorTabNetworksDesc: string;
  visualEditorFeatures: string;
  visualEditorFeatureCanvas: string;
  visualEditorFeatureCanvasDesc: string;
  visualEditorFeaturePorts: string;
  visualEditorFeaturePortsDesc: string;
  visualEditorFeatureCatalog: string;
  visualEditorFeatureCatalogDesc: string;
  visualEditorFeatureProps: string;
  visualEditorFeaturePropsDesc: string;
  visualEditorFeatureAutoSave: string;
  visualEditorFeatureAutoSaveDesc: string;
  visualEditorNetworkTypes: string;
  visualEditorSwitch: string;
  // Status Bar
  statusBarTitle: string;
  statusBarDesc: string;
  // Hover defines/labels
  hoverDefine: string;
  hoverDefineVal: string;
  hoverLabel: string;
  hoverLabelVal: string;
}

const translations: Record<Lang, GuideStrings> = {
  en: {
    title: "IC10 Guide",
    subtitle: "Complete guide to the IC10 extension for Stationeers",
    quickStart: "Quick Start",
    quickStartStep1: "Create a file",
    quickStartStep1desc: "Create a file with <code>.ic10</code> or <code>.ic</code> extension in your project.",
    quickStartStep2: "Write code",
    quickStartStep2desc: "The extension automatically highlights syntax and shows errors.",
    quickStartStep3: "Generate environment",
    quickStartStep3desc:
      "Use the <strong>IC10: Generate Environment</strong> command from the context menu or command palette (<kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>P</kbd>). This creates a <code>.ic.json</code> file with device configuration.",
    quickStartStep4: "Debug",
    quickStartStep4desc: 'Press <span class="kbd">F5</span> and select <strong>IC10: Launch</strong>.',
    features: "Features",
    featureHighlighting: "Syntax Highlighting",
    featureHighlightingDesc:
      "Instructions, registers, devices, constants, aliases, labels — all highlighted with distinct colors.",
    featureLinting: "Linting",
    featureLintingDesc: "Errors and warnings appear in real time. Checks argument counts, types, undefined symbols.",
    featureCompletion: "Autocompletion",
    featureCompletionDesc:
      "Context-aware argument hints. After <code>s</code> — devices, after <code>s d0</code> — properties (Setting, On...).",
    featureDebugger: "Debugger",
    featureDebuggerDesc:
      "Breakpoints, stepping, register/device/alias inspection. Conditional breakpoints and debug console.",
    navTitle: "Navigation & Refactoring",
    navDef: "Go to Definition",
    navDefDesc: "Ctrl+Click on alias or label to jump to definition.",
    navRefs: "Find All References",
    navRefsDesc: "Shift+F12 shows all usages of alias/label.",
    navRename: "Rename Symbol",
    navRenameDesc: "F2 renames alias/label across the entire file.",
    navSymbols: "Document Symbols",
    navSymbolsDesc: "Outline panel shows all aliases, defines, and labels in the file.",
    navFormat: "Formatting",
    navFormatDesc: "Shift+Alt+F normalizes indentation and removes trailing whitespace.",
    navActions: "Code Actions",
    navActionsDesc: 'Light bulb (Ctrl+.) suggests fixes: "Did you mean?", "Create alias".',
    hoverTitle: "Hover Documentation",
    hoverDesc: "Hover over any element:",
    hoverInstr: "Instructions",
    hoverInstrVal: "Description, arguments, example",
    hoverAlias: "Aliases",
    hoverAliasVal: "Definition (e.g. alias Sensor d0), type (device/register)",
    hoverProp: "Properties",
    hoverPropVal: "Type, description, value range",
    hoverConst: "Constants",
    hoverConstVal: "Numeric value (dec + hex)",
    hoverReg: "Registers",
    hoverRegVal: 'Associated alias if defined, otherwise "Register N"',
    completionTitle: "Argument Autocompletion",
    completionDesc: "Hints are filtered by argument type from each instruction's <code>argumentList()</code>:",
    colInstr: "Instruction",
    colArg1: "Argument 1",
    colArg2: "Argument 2",
    colArg3: "Argument 3",
    envTitle: "Environment Configuration (.ic.json)",
    envDesc: "The <code>.ic.json</code> file describes the physical connection of the chip to devices:",
    envGenerate: "Generate: right-click on <code>.ic10</code> file → <strong>Generate IC10 Environment</strong>.",
    debugTitle: "Debugging",
    debugStep1: "Create a <code>.ic.json</code> environment (see above).",
    debugStep2: "Open the <code>.ic10</code> file.",
    debugStep3: 'Press <span class="kbd">F5</span> → <strong>IC10: Launch</strong>.',
    debugStep4:
      'Use <span class="kbd">F10</span> (step over) and <span class="kbd">F11</span> (step into) for step-by-step execution.',
    debugFeatures: "Debugger Features",
    debugBreakpoints: "Breakpoints",
    debugBreakpointsDesc: 'Click on line number. Conditional: right-click → "Edit Condition"',
    debugScopes: "Scopes",
    debugScopesDesc: "Registers (r0-r17), Devices (d0-d5, db), Aliases",
    debugConsole: "Debug Console",
    debugConsoleDesc: "Type <code>r0</code>, <code>d0</code>, <code>Sensor</code> to inspect values",
    debugStep: "Step/Continue",
    debugStepDesc: "F10, F11, F5",
    settingsTitle: "Settings",
    settingsDesc: 'Open Ctrl+, and search for "IC10":',
    colSetting: "Setting",
    colDefault: "Default",
    colDescription: "Description",
    commandsTitle: "Commands",
    commandsDesc: 'Ctrl+Shift+P → "IC10":',
    snippetsTitle: "Snippets",
    snippetsDesc: "Type prefix and press Tab:",
    linksTitle: "Links",
    featureVisualEditor: "Visual Editor",
    featureVisualEditorDesc:
      "Visual node-based editor for .ic.json environment files. Drag-and-drop devices, connect ports, configure networks.",
    visualEditorTitle: "Visual Environment Editor",
    visualEditorDesc:
      "Open any <code>.ic.json</code> file to edit your device environment visually. The editor opens automatically, or use the toolbar icon / context menu.",
    visualEditorTabChips: "Chips",
    visualEditorTabDevices: "Devices",
    visualEditorTabNetworks: "Networks",
    visualEditorTabChipsDesc: "Manage chips linked to .ic10 code files.",
    visualEditorTabDevicesDesc: "Add devices from the catalog, view and edit device properties.",
    visualEditorTabNetworksDesc: "View and manage networks (Data, Power, Pipe, Chute, Landing).",
    visualEditorFeatures: "Visual Editor Features",
    visualEditorFeatureCanvas: "Node Canvas",
    visualEditorFeatureCanvasDesc:
      "Drag devices on the canvas. MiniMap for navigation, zoom controls, snap-to-grid positioning.",
    visualEditorFeaturePorts: "Port Connections",
    visualEditorFeaturePortsDesc:
      "Drag from one port to another to create network connections. Incompatible ports are greyed out during drag.",
    visualEditorFeatureCatalog: "Device Catalog",
    visualEditorFeatureCatalogDesc:
      "Browse all Stationeers devices with images, search by name, filter by tags (Logic, Power, Pipe, etc.).",
    visualEditorFeatureProps: "Property Editor",
    visualEditorFeaturePropsDesc:
      "Select a device to edit its Ports (network mapping), Properties (logic values), and Slots (equipment).",
    visualEditorFeatureAutoSave: "Auto-Save",
    visualEditorFeatureAutoSaveDesc: "Changes are saved automatically to the .ic.json file with a short delay.",
    visualEditorNetworkTypes: "Network Types",
    visualEditorSwitch:
      "Switch between visual editor and raw JSON: right-click tab → <strong>Open Visual Editor</strong> or <strong>Open as JSON</strong>.",
    statusBarTitle: "Status Bar",
    statusBarDesc:
      "When an IC10 file is active, the status bar shows <code>$(code) IC10</code> with real-time error and warning counts.",
    hoverDefine: "Defines",
    hoverDefineVal: "Defined value (e.g. define MAX_TEMP 100)",
    hoverLabel: "Labels",
    hoverLabelVal: "Line number where the label is defined",
  },
  ru: {
    title: "IC10 Руководство",
    subtitle: "Полное руководство по расширению IC10 для Stationeers",
    quickStart: "Быстрый старт",
    quickStartStep1: "Создайте файл",
    quickStartStep1desc: "Создайте файл с расширением <code>.ic10</code> или <code>.ic</code> в вашем проекте.",
    quickStartStep2: "Напишите код",
    quickStartStep2desc: "Расширение автоматически подсветит синтаксис и покажет ошибки.",
    quickStartStep3: "Создайте окружение",
    quickStartStep3desc:
      "Используйте команду <strong>IC10: Generate Environment</strong> из контекстного меню или палитры команд (<kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>P</kbd>). Это создаст файл <code>.ic.json</code> с конфигурацией устройств.",
    quickStartStep4: "Отладка",
    quickStartStep4desc: 'Нажмите <span class="kbd">F5</span> и выберите <strong>IC10: Launch</strong>.',
    features: "Возможности",
    featureHighlighting: "Подсветка синтаксиса",
    featureHighlightingDesc:
      "Инструкции, регистры, устройства, константы, alias, label — всё подсвечивается разными цветами.",
    featureLinting: "Линтинг",
    featureLintingDesc:
      "Ошибки и предупреждения появляются в реальном времени. Проверяется количество аргументов, типы, неопределённые символы.",
    featureCompletion: "Автодополнение",
    featureCompletionDesc:
      "Контекстные подсказки для аргументов инструкций. После <code>s</code> — устройства, после <code>s d0</code> — свойства (Setting, On...).",
    featureDebugger: "Отладчик",
    featureDebuggerDesc:
      "Брейкпоинты, stepping, инспекция регистров/устройств/alias. Условные брейкпоинты и debug console.",
    navTitle: "Навигация и рефакторинг",
    navDef: "Go to Definition",
    navDefDesc: "Ctrl+Click на alias или label переход к определению.",
    navRefs: "Find All References",
    navRefsDesc: "Shift+F12 показывает все использования alias/label.",
    navRename: "Rename Symbol",
    navRenameDesc: "F2 переименовывает alias/label во всём файле.",
    navSymbols: "Document Symbols",
    navSymbolsDesc: "Панель Outline показывает все alias, define, label в файле.",
    navFormat: "Formatting",
    navFormatDesc: "Shift+Alt+F нормализует отступы и убирает лишние пробелы.",
    navActions: "Code Actions",
    navActionsDesc: 'Лампочка (Ctrl+.) предлагает исправления: "Did you mean?", "Create alias".',
    hoverTitle: "Hover-подсказки",
    hoverDesc: "Наведите курсор на любой элемент:",
    hoverInstr: "Инструкции",
    hoverInstrVal: "Описание инструкции, аргументы, пример",
    hoverAlias: "Alias",
    hoverAliasVal: "Определение (напр. alias Sensor d0), тип (устройство/регистр)",
    hoverProp: "Свойства",
    hoverPropVal: "Тип, описание, диапазон значений",
    hoverConst: "Константы",
    hoverConstVal: "Числовое значение (dec + hex)",
    hoverReg: "Регистры",
    hoverRegVal: 'Alias если определён, иначе "Register N"',
    completionTitle: "Автодополнение аргументов",
    completionDesc: "Подсказки фильтруются по типу аргумента из <code>argumentList()</code> каждой инструкции:",
    colInstr: "Инструкция",
    colArg1: "Аргумент 1",
    colArg2: "Аргумент 2",
    colArg3: "Аргумент 3",
    envTitle: "Конфигурация окружения (.ic.json)",
    envDesc: "Файл <code>.ic.json</code> описывает физическое подключение чипа к устройствам:",
    envGenerate:
      "Генерация: контекстное меню на <code>.ic10</code> файле → <strong>Generate IC10 Environment</strong>.",
    debugTitle: "Отладка",
    debugStep1: "Создайте <code>.ic.json</code> окружение (см. выше).",
    debugStep2: "Откройте <code>.ic10</code> файл.",
    debugStep3: 'Нажмите <span class="kbd">F5</span> → <strong>IC10: Launch</strong>.',
    debugStep4:
      'Используйте <span class="kbd">F10</span> (step over) и <span class="kbd">F11</span> (step into) для пошагового выполнения.',
    debugFeatures: "Возможности отладчика",
    debugBreakpoints: "Брейкпоинты",
    debugBreakpointsDesc: 'Клик по номеру строки. Условные: правый клик → "Edit Condition"',
    debugScopes: "Scopes",
    debugScopesDesc: "Registers (r0-r17), Devices (d0-d5, db), Aliases",
    debugConsole: "Debug Console",
    debugConsoleDesc: "Введите <code>r0</code>, <code>d0</code>, <code>Sensor</code> для инспекции",
    debugStep: "Step/Continue",
    debugStepDesc: "F10, F11, F5",
    settingsTitle: "Настройки",
    settingsDesc: 'Откройте Ctrl+, и найдите "IC10":',
    colSetting: "Настройка",
    colDefault: "По умолчанию",
    colDescription: "Описание",
    commandsTitle: "Команды",
    commandsDesc: 'Ctrl+Shift+P → "IC10":',
    snippetsTitle: "Сниппеты",
    snippetsDesc: "Введите префикс и нажмите Tab:",
    linksTitle: "Ссылки",
    featureVisualEditor: "Визуальный редактор",
    featureVisualEditorDesc:
      "Визуальный нодовый редактор для файлов окружения .ic.json. Перетаскивайте устройства, подключайте порты, настраивайте сети.",
    visualEditorTitle: "Визуальный редактор окружения",
    visualEditorDesc:
      "Откройте любой файл <code>.ic.json</code> для визуального редактирования конфигурации устройств. Редактор открывается автоматически или через иконку на панели / контекстное меню.",
    visualEditorTabChips: "Чипы",
    visualEditorTabDevices: "Устройства",
    visualEditorTabNetworks: "Сети",
    visualEditorTabChipsDesc: "Управление чипами, привязанными к файлам .ic10.",
    visualEditorTabDevicesDesc: "Добавление устройств из каталога, просмотр и редактирование свойств.",
    visualEditorTabNetworksDesc: "Просмотр и управление сетями (Data, Power, Pipe, Chute, Landing).",
    visualEditorFeatures: "Возможности визуального редактора",
    visualEditorFeatureCanvas: "Нодовый канвас",
    visualEditorFeatureCanvasDesc:
      "Перетаскивайте устройства по канвасу. MiniMap для навигации, контроль зума, привязка к сетке.",
    visualEditorFeaturePorts: "Подключение портов",
    visualEditorFeaturePortsDesc:
      "Тяните от порта к порту для создания сетевого подключения. Несовместимые порты серые во время перетаскивания.",
    visualEditorFeatureCatalog: "Каталог устройств",
    visualEditorFeatureCatalogDesc:
      "Просмотр всех устройств Stationeers с изображениями, поиск по имени, фильтрация по тегам (Logic, Power, Pipe и др.).",
    visualEditorFeatureProps: "Редактор свойств",
    visualEditorFeaturePropsDesc:
      "Выберите устройство для редактирования Портов (привязка к сетям), Свойств (значения логики) и Слотов (снаряжение).",
    visualEditorFeatureAutoSave: "Автосохранение",
    visualEditorFeatureAutoSaveDesc: "Изменения автоматически сохраняются в файл .ic.json с небольшой задержкой.",
    visualEditorNetworkTypes: "Типы сетей",
    visualEditorSwitch:
      "Переключение между визуальным редактором и JSON: правый клик по вкладке → <strong>Open Visual Editor</strong> или <strong>Open as JSON</strong>.",
    statusBarTitle: "Статус-бар",
    statusBarDesc:
      "При открытии IC10 файла в статус-баре отображается <code>$(code) IC10</code> с количеством ошибок и предупреждений в реальном времени.",
    hoverDefine: "Define",
    hoverDefineVal: "Значениеdefine (напр. define MAX_TEMP 100)",
    hoverLabel: "Label",
    hoverLabelVal: "Номер строки, где определён label",
  },
};

// Detect language from VS Code locale
function detectLang(): Lang {
  const locale = vscode.env.language || "en";
  return locale.startsWith("ru") ? "ru" : "en";
}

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

  const lang = detectLang();
  currentPanel.webview.html = buildGuideHtml(lang);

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

function t(lang: Lang): GuideStrings {
  return translations[lang];
}

function buildGuideHtml(lang: Lang): string {
  const s = t(lang);

  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${s.title}</title>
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

<h1>${s.title} <span class="version">v3.0</span></h1>
<p class="subtitle">${s.subtitle}</p>

<h2><span class="section-icon"> </span>${s.quickStart}</h2>
<ol class="steps">
  <li><strong>${s.quickStartStep1}</strong> — ${s.quickStartStep1desc}</li>
  <li><strong>${s.quickStartStep2}</strong> — ${s.quickStartStep2desc}
    <pre><code>alias Sensor d0
alias Light d1

main:
    l r0 Sensor Temperature
    s Light Setting r0
    yield
    j main</code></pre>
  </li>
  <li><strong>${s.quickStartStep3}</strong> — ${s.quickStartStep3desc}</li>
  <li><strong>${s.quickStartStep4}</strong> — ${s.quickStartStep4desc}</li>
</ol>

<h2><span class="section-icon">⚡</span>${s.features}</h2>
<div class="grid">
  <div class="card">
    <h3>${s.featureHighlighting}</h3>
    <p>${s.featureHighlightingDesc}</p>
  </div>
  <div class="card">
    <h3>${s.featureLinting}</h3>
    <p>${s.featureLintingDesc}</p>
  </div>
  <div class="card">
    <h3>${s.featureCompletion}</h3>
    <p>${s.featureCompletionDesc}</p>
  </div>
  <div class="card">
    <h3>${s.featureDebugger}</h3>
    <p>${s.featureDebuggerDesc}</p>
  </div>
  <div class="card" style="grid-column: 1 / -1;">
    <h3>${s.featureVisualEditor}</h3>
    <p>${s.featureVisualEditorDesc}</p>
  </div>
</div>

<h2><span class="section-icon"> </span>${s.navTitle}</h2>
<div class="card">
  <div class="feature"><span class="icon"> </span><div><strong>${s.navDef}</strong> — ${s.navDefDesc}</div></div>
  <div class="feature"><span class="icon"> </span><div><strong>${s.navRefs}</strong> — ${s.navRefsDesc}</div></div>
  <div class="feature"><span class="icon"> </span><div><strong>${s.navRename}</strong> — ${s.navRenameDesc}</div></div>
  <div class="feature"><span class="icon"> </span><div><strong>${s.navSymbols}</strong> — ${s.navSymbolsDesc}</div></div>
  <div class="feature"><span class="icon"> </span><div><strong>${s.navFormat}</strong> — ${s.navFormatDesc}</div></div>
  <div class="feature"><span class="icon"> </span><div><strong>${s.navActions}</strong> — ${s.navActionsDesc}</div></div>
</div>

<h2><span class="section-icon"> ️</span>${s.statusBarTitle}</h2>
<p>${s.statusBarDesc}</p>

<h2><span class="section-icon"> </span>${s.hoverTitle}</h2>
<p>${s.hoverDesc}</p>
<table>
  <tr><th>Element</th><th>Shows</th></tr>
  <tr><td><code>add</code>, <code>l</code>, <code>s</code>...</td><td>${s.hoverInstrVal}</td></tr>
  <tr><td><code>Sensor</code></td><td>${s.hoverAliasVal}</td></tr>
  <tr><td><code>Temperature</code></td><td>${s.hoverPropVal}</td></tr>
  <tr><td><code>HASH("...")</code></td><td>${s.hoverConstVal}</td></tr>
  <tr><td><code>r0</code>..r<code>r17</code></td><td>${s.hoverRegVal}</td></tr>
  <tr><td><code>MAX_TEMP</code></td><td>${s.hoverDefineVal}</td></tr>
  <tr><td><code>main</code></td><td>${s.hoverLabelVal}</td></tr>
</table>

<h2><span class="section-icon"> </span>${s.completionTitle}</h2>
<p>${s.completionDesc}</p>
<table>
  <tr><th>${s.colInstr}</th><th>${s.colArg1}</th><th>${s.colArg2}</th><th>${s.colArg3}</th></tr>
  <tr><td><code>s</code></td><td>${lang === "ru" ? "Устройства (d0-d5, db)" : "Devices (d0-d5, db)"}</td><td>LogicType (Setting, On...)</td><td>${lang === "ru" ? "Числа/регистры" : "Numbers/registers"}</td></tr>
  <tr><td><code>l</code></td><td>${lang === "ru" ? "Регистры (r0-r17)" : "Registers (r0-r17)"}</td><td>${lang === "ru" ? "Устройства" : "Devices"}</td><td>LogicType</td></tr>
  <tr><td><code>add</code></td><td>${lang === "ru" ? "Регистры" : "Registers"}</td><td>${lang === "ru" ? "Регистры/числа" : "Registers/numbers"}</td><td>${lang === "ru" ? "Регистры/числа" : "Registers/numbers"}</td></tr>
  <tr><td><code>j</code></td><td>${lang === "ru" ? "Label'ы" : "Labels"}</td><td>—</td><td>—</td></tr>
  <tr><td><code>alias</code></td><td>${lang === "ru" ? "Имя (свободный текст)" : "Name (free text)"}</td><td>${lang === "ru" ? "Регистры/устройства" : "Registers/devices"}</td><td>—</td></tr>
</table>

<h2><span class="section-icon"> </span>${s.envTitle}</h2>
<p>${s.envDesc}</p>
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
<p>${s.envGenerate}</p>

<h2><span class="section-icon"> ️</span>${s.visualEditorTitle}</h2>
<p>${s.visualEditorDesc}</p>
<p>${s.visualEditorSwitch}</p>

<h3>${lang === "ru" ? "Вкладки панели" : "Side Panel Tabs"}</h3>
<table>
  <tr><th>${lang === "ru" ? "Вкладка" : "Tab"}</th><th>${lang === "ru" ? "Описание" : "Description"}</th></tr>
  <tr><td><strong>${s.visualEditorTabChips}</strong></td><td>${s.visualEditorTabChipsDesc}</td></tr>
  <tr><td><strong>${s.visualEditorTabDevices}</strong></td><td>${s.visualEditorTabDevicesDesc}</td></tr>
  <tr><td><strong>${s.visualEditorTabNetworks}</strong></td><td>${s.visualEditorTabNetworksDesc}</td></tr>
</table>

<h3>${s.visualEditorFeatures}</h3>
<table>
  <tr><th>${lang === "ru" ? "Функция" : "Feature"}</th><th>${lang === "ru" ? "Описание" : "Description"}</th></tr>
  <tr><td>${s.visualEditorFeatureCanvas}</td><td>${s.visualEditorFeatureCanvasDesc}</td></tr>
  <tr><td>${s.visualEditorFeaturePorts}</td><td>${s.visualEditorFeaturePortsDesc}</td></tr>
  <tr><td>${s.visualEditorFeatureCatalog}</td><td>${s.visualEditorFeatureCatalogDesc}</td></tr>
  <tr><td>${s.visualEditorFeatureProps}</td><td>${s.visualEditorFeaturePropsDesc}</td></tr>
  <tr><td>${s.visualEditorFeatureAutoSave}</td><td>${s.visualEditorFeatureAutoSaveDesc}</td></tr>
</table>

<h3>${s.visualEditorNetworkTypes}</h3>
<table>
  <tr><th>${lang === "ru" ? "Тип" : "Type"}</th><th>${lang === "ru" ? "Цвет" : "Color"}</th><th>${lang === "ru" ? "Назначение" : "Purpose"}</th></tr>
  <tr><td><code>data</code></td><td style="color: #22c55e;">${lang === "ru" ? "Зелёный" : "Green"}</td><td>${lang === "ru" ? "Передача данных" : "Data transfer"}</td></tr>
  <tr><td><code>power</code></td><td style="color: #f91616;">${lang === "ru" ? "Красный" : "Red"}</td><td>${lang === "ru" ? "Электропитание" : "Power supply"}</td></tr>
  <tr><td><code>pipe</code></td><td style="color: #e7f222;">${lang === "ru" ? "Жёлтый" : "Yellow"}</td><td>${lang === "ru" ? "Трубопроводы (газ)" : "Pipes (gas)"}</td></tr>
  <tr><td><code>chute</code></td><td style="color: #ffffff;">${lang === "ru" ? "Белый" : "White"}</td><td>${lang === "ru" ? "Транспортные ленты" : "Conveyor belts"}</td></tr>
  <tr><td><code>landing</code></td><td style="color: #eb91d2;">${lang === "ru" ? "Розовый" : "Pink"}</td><td>${lang === "ru" ? "Посадочные площадки" : "Landing pads"}</td></tr>
</table>

<h2><span class="section-icon"> ️</span>${s.debugTitle}</h2>
<div class="card">
  <ol class="steps">
    <li>${s.debugStep1}</li>
    <li>${s.debugStep2}</li>
    <li>${s.debugStep3}</li>
    <li>${s.debugStep4}</li>
  </ol>
</div>
<h3>${s.debugFeatures}</h3>
<table>
  <tr><th>Feature</th><th>Description</th></tr>
  <tr><td>${s.debugBreakpoints}</td><td>${s.debugBreakpointsDesc}</td></tr>
  <tr><td>${s.debugScopes}</td><td>${s.debugScopesDesc}</td></tr>
  <tr><td>${s.debugConsole}</td><td>${s.debugConsoleDesc}</td></tr>
  <tr><td>${s.debugStep}</td><td>${s.debugStepDesc}</td></tr>
</table>

<h2><span class="section-icon">⚙️</span>${s.settingsTitle}</h2>
<p>${s.settingsDesc}</p>
<table>
  <tr><th>${s.colSetting}</th><th>${s.colDefault}</th><th>${s.colDescription}</th></tr>
  <tr><td><code>ic10.linting.enabled</code></td><td><code>true</code></td><td>${lang === "ru" ? "Включить линтинг" : "Enable linting"}</td></tr>
  <tr><td><code>ic10.linting.severity</code></td><td><code>warning</code></td><td>${lang === "ru" ? "Уровень серьёзности" : "Diagnostic severity level"}</td></tr>
  <tr><td><code>ic10.formatting.indentStyle</code></td><td><code>tab</code></td><td>${lang === "ru" ? "Стиль отступов (tab/space)" : "Indent style (tab/space)"}</td></tr>
  <tr><td><code>ic10.formatting.indentSize</code></td><td><code>4</code></td><td>${lang === "ru" ? "Размер отступа" : "Indent size"}</td></tr>
  <tr><td><code>ic10.completion.contextAware</code></td><td><code>true</code></td><td>${lang === "ru" ? "Контекстные подсказки" : "Context-aware hints"}</td></tr>
  <tr><td><code>ic10.debug.stopOnEntry</code></td><td><code>true</code></td><td>${lang === "ru" ? "Остановка на первой строке" : "Stop on first line"}</td></tr>
  <tr><td><code>ic10.editor.autoOpen</code></td><td><code>false</code></td><td>${lang === "ru" ? "Автооткрытие визуального редактора для .ic.json" : "Auto-open visual editor for .ic.json files"}</td></tr>
</table>

<h2><span class="section-icon"> </span>${s.commandsTitle}</h2>
<p>${s.commandsDesc}</p>
<table>
  <tr><th>Command</th><th>Description</th></tr>
  <tr><td><code>IC10: Generate Environment</code></td><td>${lang === "ru" ? "Создать .ic.json из .ic10 файла" : "Create .ic.json from .ic10 file"}</td></tr>
  <tr><td><code>IC10: Validate All Files</code></td><td>${lang === "ru" ? "Проверить все .ic10 файлы" : "Validate all .ic10 files in workspace"}</td></tr>
  <tr><td><code>IC10: Toggle Linting</code></td><td>${lang === "ru" ? "Включить/выключить линтинг" : "Toggle linting on/off"}</td></tr>
  <tr><td><code>IC10: Show Guide</code></td><td>${lang === "ru" ? "Открыть это руководство" : "Open this guide"}</td></tr>
  <tr><td><code>Open Visual Editor</code></td><td>${lang === "ru" ? "Открыть .ic.json в визуальном редакторе" : "Open .ic.json in the visual editor"}</td></tr>
  <tr><td><code>Save Environment</code></td><td>${lang === "ru" ? "Сохранить из визуального редактора" : "Save from the visual editor"}</td></tr>
  <tr><td><code>Open as JSON</code></td><td>${lang === "ru" ? "Переключить на JSON-редактор" : "Switch to raw JSON editor"}</td></tr>
</table>

<h2><span class="section-icon"> </span>${s.snippetsTitle}</h2>
<p>${s.snippetsDesc}</p>
<table>
  <tr><th>Prefix</th><th>Description</th></tr>
  <tr><td><code>loop</code></td><td>${lang === "ru" ? "Основной цикл с yield" : "Main loop with yield"}</td></tr>
  <tr><td><code>ifeq</code></td><td>${lang === "ru" ? "Условный переход если равно" : "Conditional branch if equal"}</td></tr>
  <tr><td><code>ifne</code></td><td>${lang === "ru" ? "Условный переход если не равно" : "Conditional branch if not equal"}</td></tr>
  <tr><td><code>device</code></td><td>${lang === "ru" ? "Загрузка свойства устройства" : "Load device property"}</td></tr>
  <tr><td><code>set</code></td><td>${lang === "ru" ? "Установка свойства устройства" : "Set device property"}</td></tr>
  <tr><td><code>math</code></td><td>${lang === "ru" ? "Математическая операция (add, sub, mul, div)" : "Math operation (add, sub, mul, div)"}</td></tr>
  <tr><td><code>compare</code></td><td>${lang === "ru" ? "Сравнение и сохранение результата" : "Compare and store result"}</td></tr>
  <tr><td><code>hash</code></td><td>${lang === "ru" ? "Хеширование строки" : "Hash a string value"}</td></tr>
  <tr><td><code>const</code></td><td>${lang === "ru" ? "Определение константы" : "Define a constant"}</td></tr>
  <tr><td><code>alias</code></td><td>${lang === "ru" ? "Создание алиаса регистра" : "Create register alias"}</td></tr>
  <tr><td><code>sleep</code></td><td>${lang === "ru" ? "Пауза на N секунд" : "Sleep for N seconds"}</td></tr>
  <tr><td><code>batch</code></td><td>${lang === "ru" ? "Пакетная загрузка по хешу устройства" : "Batch load by device hash"}</td></tr>
</table>

<h2><span class="section-icon"> </span>${s.linksTitle}</h2>
<ul style="list-style: none; padding: 0;">
  <li><a href="https://stationeers-wiki.com/IC10">Stationeers IC10 Wiki</a></li>
  <li><a href="https://github.com/Traineratwot/vscode-ic10">GitHub Repository</a></li>
  <li><a href="https://marketplace.visualstudio.com/items?itemName=Traineratwot.stationeers-ic10">VS Code Marketplace</a></li>
</ul>

</body>
</html>`;
}
