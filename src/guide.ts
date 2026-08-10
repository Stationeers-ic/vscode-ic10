// IC10 Guide - welcome page and documentation webview
import * as vscode from "vscode";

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

  currentPanel.webview.html = getGuideHtml();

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
    // Delay to let the editor fully load
    setTimeout(() => showGuide(context), 2000);
  }
}

function getGuideHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>IC10 Guide</title>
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
    pre code {
      background: none;
      padding: 0;
    }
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
    th {
      font-weight: 600;
      opacity: 0.8;
    }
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
    .section-icon {
      margin-right: 8px;
    }
  </style>
</head>
<body>

<h1>IC10 Guide <span class="version">v3.1</span></h1>
<p class="subtitle">Полное руководство по расширению для IC10 в Stationeers</p>

<h2><span class="section-icon"> </span>Быстрый старт</h2>

<ol class="steps">
  <li>
    <strong>Создайте файл</strong> с расширением <code>.ic10</code> или <code>.ic</code> в вашем проекте.
  </li>
  <li>
    <strong>Напишите код</strong> — расширение автоматически подсветит синтаксис и покажет ошибки.
    <pre><code>alias Sensor d0
alias Light d1

main:
    l r0 Sensor Temperature
    s Light Setting r0
    yield
    j main</code></pre>
  </li>
  <li>
    <strong>Создайте окружение</strong> — нажмите иконку <code>$(file-add)</code> в заголовке редактора или используйте команду <code>IC10: Generate Environment</code>. Это создаст файл <code>.ic.json</code> с конфигурацией устройств.
  </li>
  <li>
    <strong>Отлаживайте</strong> — нажмите <span class="kbd">F5</span> и выберите <strong>IC10: Launch</strong>.
  </li>
</ol>

<h2><span class="section-icon">⚡</span>Возможности</h2>

<div class="grid">
  <div class="card">
    <h3>Подсветка синтаксиса</h3>
    <p>Инструкции, регистры, устройства, константы, alias, label — всё подсвечивается разными цветами.</p>
  </div>
  <div class="card">
    <h3>Линтинг</h3>
    <p>Ошибки и предупреждения появляются в реальном времени. Проверяется количество аргументов, типы, неопределённые символы.</p>
  </div>
  <div class="card">
    <h3>Автодополнение</h3>
    <p>Контекстные подсказки для аргументов инструкций. После <code>s</code> — устройства, после <code>s d0</code> — свойства (Setting, On...).</p>
  </div>
  <div class="card">
    <h3>Отладчик</h3>
    <p>Брейкпоинты, stepping, инспекция регистров/устройств/alias. Условные брейкпоинты и debug console.</p>
  </div>
</div>

<h2><span class="section-icon"> </span>Навигация и рефакторинг</h2>

<div class="card">
  <div class="feature">
    <span class="icon"> </span>
    <div><strong>Go to Definition</strong> — <span class="kbd">Ctrl</span>+<span class="kbd">Click</span> на alias или label переход к определению.</div>
  </div>
  <div class="feature">
    <span class="icon"> </span>
    <div><strong>Find All References</strong> — <span class="kbd">Shift</span>+<span class="kbd">F12</span> показывает все использования alias/label.</div>
  </div>
  <div class="feature">
    <span class="icon"> </span>
    <div><strong>Rename Symbol</strong> — <span class="kbd">F2</span> переименовывает alias/label во всём файле.</div>
  </div>
  <div class="feature">
    <span class="icon"> </span>
    <div><strong>Document Symbols</strong> — панель Outline показывает все alias, define, label в файле.</div>
  </div>
  <div class="feature">
    <span class="icon"> </span>
    <div><strong>Formatting</strong> — <span class="kbd">Shift</span>+<span class="kbd">Alt</span>+<span class="kbd">F</span> нормализует отступы и убирает лишние пробелы.</div>
  </div>
  <div class="feature">
    <span class="icon"> </span>
    <div><strong>Code Actions</strong> — лампочка (<span class="kbd">Ctrl</span>+<span class="kbd">.</span>) предлагает исправления: "Did you mean?", "Create alias".</div>
  </div>
</div>

<h2><span class="section-icon"> </span>Hover-подсказки</h2>

<p>Наведите курсор на любой элемент:</p>

<table>
  <tr><th>Элемент</th><th>Что показывает</th></tr>
  <tr><td><code>add</code>, <code>l</code>, <code>s</code>...</td><td>Описание инструкции, аргументы, пример</td></tr>
  <tr><td><code>Sensor</code> (alias)</td><td>Определение: <code>alias Sensor d0</code>, тип (устройство/регистр)</td></tr>
  <tr><td><code>Temperature</code> (свойство)</td><td>Тип, описание, диапазон значений</td></tr>
  <tr><td><code>HASH("...")</code></td><td>Числовое значение константы (dec + hex)</td></tr>
  <tr><td><code>r0</code>..r<code>r17</code></td><td>Alias если определён, иначе "Register N"</td></tr>
</table>

<h2><span class="section-icon"> </span>Автодополнение аргументов</h2>

<p>Подсказки фильтруются по типу аргумента из <code>argumentList()</code> каждой инструкции:</p>

<table>
  <tr><th>Инструкция</th><th>Аргумент 1</th><th>Аргумент 2</th><th>Аргумент 3</th></tr>
  <tr><td><code>s</code></td><td>Устройства (d0-d5, db)</td><td>LogicType (Setting, On...)</td><td>Числа/регистры</td></tr>
  <tr><td><code>l</code></td><td>Регистры (r0-r17)</td><td>Устройства</td><td>LogicType</td></tr>
  <tr><td><code>add</code></td><td>Регистры</td><td>Регистры/числа</td><td>Регистры/числа</td></tr>
  <tr><td><code>j</code></td><td>Label'ы</td><td>—</td><td>—</td></tr>
  <tr><td><code>alias</code></td><td>Имя (свободный текст)</td><td>Регистры/устройства</td><td>—</td></tr>
</table>

<h2><span class="section-icon"> </span>Конфигурация окружения (.ic.json)</h2>

<p>Файл <code>.ic.json</code> описывает физическое подключение чипа к устройствам:</p>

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

<p>Генерация: контекстное меню на <code>.ic10</code> файле → <strong>Generate IC10 Environment</strong>.</p>

<h2><span class="section-icon"> ️</span>Отладка</h2>

<div class="card">
  <ol class="steps">
    <li>Создайте <code>.ic.json</code> окружение (см. выше).</li>
    <li>Откройте <code>.ic10</code> файл.</li>
    <li>Нажмите <span class="kbd">F5</span> → <strong>IC10: Launch</strong>.</li>
    <li>Используйте <span class="kbd">F10</span> (step over) и <span class="kbd">F11</span> (step into) для пошагового выполнения.</li>
  </ol>
</div>

<h3>Возможности отладчика</h3>
<table>
  <tr><th>Функция</th><th>Описание</th></tr>
  <tr><td>Брейкпоинты</td><td>Клик по номеру строки. Условные: правый клик → "Edit Condition"</td></tr>
  <tr><td>Scopes</td><td>Registers (r0-r17), Devices (d0-d5, db), Aliases</td></tr>
  <tr><td>Debug Console</td><td>Введите <code>r0</code>, <code>d0</code>, <code>Sensor</code> для инспекции</td></tr>
  <tr><td>Step/Continue</td><td><span class="kbd">F10</span>, <span class="kbd">F11</span>, <span class="kbd">F5</span></td></tr>
</table>

<h2><span class="section-icon">⚙️</span>Настройки</h2>

<p>Откройте <span class="kbd">Ctrl</span>+<span class="kbd">,</span> и найдите "IC10":</p>

<table>
  <tr><th>Настройка</th><th>По умолчанию</th><th>Описание</th></tr>
  <tr><td><code>ic10.linting.enabled</code></td><td><code>true</code></td><td>Включить линтинг</td></tr>
  <tr><td><code>ic10.linting.severity</code></td><td><code>warning</code></td><td>Уровень серьёзности ошибок</td></tr>
  <tr><td><code>ic10.formatting.indentStyle</code></td><td><code>tab</code></td><td>Стиль отступов (tab/space)</td></tr>
  <tr><td><code>ic10.formatting.indentSize</code></td><td><code>4</code></td><td>Размер отступа (для пробелов)</td></tr>
  <tr><td><code>ic10.completion.contextAware</code></td><td><code>true</code></td><td>Контекстные подсказки аргументов</td></tr>
  <tr><td><code>ic10.debug.stopOnEntry</code></td><td><code>true</code></td><td>Остановка на первой строке</td></tr>
</table>

<h2><span class="section-icon"> </span>Команды</h2>

<p><span class="kbd">Ctrl</span>+<span class="kbd">Shift</span>+<span class="kbd">P</span> → "IC10":</p>

<table>
  <tr><th>Команда</th><th>Описание</th></tr>
  <tr><td><code>IC10: Generate Environment</code></td><td>Создать .ic.json из .ic10 файла</td></tr>
  <tr><td><code>IC10: Validate All Files</code></td><td>Проверить все .ic10 файлы в workspace</td></tr>
  <tr><td><code>IC10: Toggle Linting</code></td><td>Включить/выключить линтинг</td></tr>
  <tr><td><code>IC10: Show Guide</code></td><td>Открыть этот гайд</td></tr>
</table>

<h2><span class="section-icon"> </span>Сниппеты</h2>

<p>Введите префикс и нажмите <span class="kbd">Tab</span>:</p>

<table>
  <tr><th>Префикс</th><th>Описание</th></tr>
  <tr><td><code>mainloop</code></td><td>Шаблон основного цикла</td></tr>
  <tr><td><code>device</code></td><td>Настройка alias для устройства</td></tr>
  <tr><td><code>branch</code></td><td>Условный переход</td></tr>
</table>

<h2><span class="section-icon"> </span>Ссылки</h2>

<ul style="list-style: none; padding: 0;">
  <li><a href="https://stationeers-wiki.com/IC10">Stationeers IC10 Wiki</a></li>
  <li><a href="https://github.com/Traineratwot/vscode-ic10">GitHub Repository</a></li>
  <li><a href="https://marketplace.visualstudio.com/items?itemName=Traineratwot.stationeers-ic10">VS Code Marketplace</a></li>
</ul>

</body>
</html>`;
}
