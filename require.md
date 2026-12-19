# Требования для перехода в топ VS Code расширений

Анализ текущего состояния проекта и того, чего не хватает для звания "одного из лучших" расширений для IC10.

---

## Что уже есть (текущий baseline)

- Syntax highlighting (TextMate + semantic tokens)
- Linting / диагностика через LSP
- Автодополнение (инструкции, регистры, устройства, константы)
- Hover-документация по инструкциям
- Debug adapter (брейкпоинты, stepping, инспекция переменных)
- 12 сниппетов
- Генерация .ic.json окружения
- JSON Schema валидация для .ic.json

---

## 1. Code Intelligence (критично)

### 1.1 Go to Definition / Find All References

Нет навигации по `alias` и `label`. В файле из 200 строк это теряется.

- `alias Sensor d0` → клик на `Sensor` в `l r0 Sensor Activate` → переход к определению
- `main:` → клик на `j main` → переход к лейблу
- Find All References для alias/label — показать все использования

**Реализация:** `connection.onDefinition`, `connection.onReferences` в server.ts

### 1.2 Document Symbols (Outline)

Нет навигации по структуре файла. Панель Outline пустая.

- Показать все `alias`, `define`, `label` как символы
- Группировка: Labels → Aliases → Defines

**Реализация:** `connection.onDocumentSymbol`

### 1.3 Rename Symbol

Нельзя переименовать alias/label — придётся искать вручную.

- Переименование alias во всех местах использования
- Переименование label во всех `j`, `jal`, `jr` и определении

**Реализация:** `connection.onRenameRequest`

### 1.4 Code Actions / Quick Fixes

Нет подсказок для исправления ошибок. Ошибка есть — но как исправить, непонятно.

- "Did you mean?" для опечаток в инструкциях/aliases
- "Create alias" когда используется неопределённый символ
- "Add missing argument" для неполных инструкций

**Реализация:** `connection.onCodeAction`

### 1.5 Formatting

Нет автоформатирования. Каждый пишет как хочет.

- Выравнивание инструкций (tab/space)
- Нормализация отступов
- Удаление trailing whitespace

**Реализация:** `connection.onDocumentFormatting`, `connection.onDocumentRangeFormatting`

---

## 2. Completion (важно)

### 2.1 Context-aware автодополнение

Сейчас completion не учитывает контекст:

- После `l` / `s` → подставлять только device properties
- После `alias` → подсказывать `d0-d5`, `db`, `r0-r17`
- После `j` / `jal` → подсказывать только label'ы
- В аргументах инструкций → подсказывать подходящие alias'ы

### 2.2 Device Property Completion

При вводе `s Sensor ` → показать список свойств конкретного устройства (On, Activate, Setting и т.д.)

- Требует знания типа устройства из alias → device mapping

### 2.3 Snippet Completion в контексте

Сниппеты есть, но их мало и они не контекстные:

- Добавить 30-50 сниппетов для типовых паттернов
- Группировка по категориям: HVAC, Solar, Atmospherics, Logic

---

## 3. Hover & Documentation (важно)

### 3.1 Hover для alias

При наведении на `Sensor` показать что это `d0` (и тип устройства, если известен).

### 3.2 Hover для constants

При наведении на `HASH("StructureGasSensor")` показать числовое значение.

### 3.3 Hover для device properties

При наведении на `Activate` показать: тип (boolean), описание, диапазон значений.

### 3.4 Hover для registers

При наведении на `r0` показать alias если определён, или "Register 0".

---

## 4. Debug (важно)

### 4.1 Watch Expressions

Нет возможности добавить выражение для наблюдения (как `r0 + r1` или `Sensor.Temperature`).

### 4.2 Визуализация окружения

При дебаге устройство показано как плоский список свойств. Нужно:

- Группировка по устройствам (дерево)
- Подсветка изменённых значений между шагами
- Показать network topology

### 4.3 Conditional Breakpoints

В adapter.ts: `supportsConditionalBreakpoints: false`. Для серьёзного дебага это необходимо.

### 4.4 Logpoints

Точки с логированием без остановки — полезно для отладки циклов.

### 4.5 Inline Values

Показать значения регистров прямо в редакторе рядом с кодом.

### 4.6 Debug Console

REPL для evaluating выражений во время дебага: ввести `r0` → получить текущее значение.

---

## 5. Multi-file / Workspace (средне)

### 5.1 Workspace-wide validation

Сейчас каждый файл валидируется изолированно. В реальности несколько чипов работают в сети.

- Валидация ссылок между файлами через .ic.json
- Показать ошибки network конфигурации

### 5.2 Go to Definition между файлами

Alias определён в файле A, используется в файле B — навигация должна работать.

---

## 6. Конфигурация расширения (средне)

### 6.1 Settings

Нет пользовательских настроек. Нужно хотя бы:

```json
{
  "ic10.linting.enabled": true,
  "ic10.linting.severity": "warning",
  "ic10.formatting.indentStyle": "tab",
  "ic10.formatting.indentSize": 4,
  "ic10.completion.snippets": true,
  "ic10.debug.stopOnEntry": true
}
```

### 6.2 Настройка подсветки

Пользователь не может настроить цвета для IC10-специфичных токенов (register, device, property).

---

## 7. Тесты (критично)

### 7.1 Тесты LSP-функций

Сейчас тесты проверяют только:

- Структуру package.json
- Существование файлов
- Базовый анализатор

Не покрыто:

- Completion (контекстные подсказки)
- Hover (содержимое подсказок)
- Semantic tokens (корректность подсветки)
- Go to Definition
- Diagnostics (все типы ошибок)
- Formatting

### 7.2 Тесты Debug Adapter

Нет тестов для:

- Запуск/остановка сессии
- Breakpoint management
- Step/Continue/StepIn/StepOut
- Variable inspection
- Error handling

### 7.3 Edge Cases

- Пустой файл
- Файл только из комментариев
- Очень длинные файлы (1000+ строк)
- Невалидный .ic.json
- Отсутствующий chip file
- Unicode в комментариях/строках

---

## 8. CI/CD (критично)

### 8.1 GitHub Actions

Нет CI пайплайна. Нужно:

```yaml
# .github/workflows/ci.yml
- lint (bun lint)
- format check (bun fmt --check)
- test (bun test)
- compile and type check (bun check)
- package (vsce package)
```

### 8.2 Automated Publishing

Нет автоматической публикации в Marketplace:

- Publish на tag `v*`
- Changelog генерация
- Semantic versioning

---

## 9. Документация (важно)

### 9.1 README

Текущий README минимальный. Для Marketplace нужно:

- Скриншоты / GIF демонстрация
- Feature list с иконками
- Installation инструкции
- Known Issues секция
- Changelog ссылка
- Badge'и (version, downloads, rating)

### 9.2 Wiki / Docs Site

Нет детальной документации:

- Полный reference по инструкциям
- Примеры .ic.json конфигураций
- Debugging guide
- Troubleshooting
- Contributing guide

### 9.3 CHANGELOG

Нет CHANGELOG.md — пользователи не знают что изменилось.

---

## 10. DX / Developer Experience (средне)

### 10.1 Status Bar

Нет индикации состояния:

- Показать "IC10" когда открыт .ic10 файл
- Показать количество ошибок/предупреждений
- Клик → показать Problems panel

### 10.2 Command Palette

Мало команд. Добавить:

- `IC10: Show Instruction Reference` — справочник по инструкциям
- `IC10: Insert Device Configuration` — вставить шаблон устройства
- `IC10: Validate All Files` — валидация workspace
- `IC10: Toggle Linting` — включить/выключить линтинг

### 10.3 Code Lens

Нет Code Lens. Можно добавить:

- На `alias` → "N references"
- На `label` → "N jumps to here"
- На `.ic.json` → "Debug" / "Validate"

---

## 11. Marketplace / Distribution (средне)

### 11.1 Icon & Branding

Есть `images/logo.png`, но нужно проверить:

- Соответствие требованиям Marketplace (128x128, без скруглений)
- Dark/Light theme варианты

### 11.2 Marketplace Listing

- Keywords оптимизация (stationeers, ic10, programming, game)
- Categories правильные (есть Programming Languages, Debuggers, Snippets)
- Repository link
- License файл

### 11.3 GitHub Templates

Нет шаблонов:

- Bug report
- Feature request
- Pull request template

---

## Приоритет реализации

| #   | Задача                               | Влияние | Сложность |
| --- | ------------------------------------ | ------- | --------- |
| 1   | Go to Definition + References        | Высокое | Средняя   |
| 2   | Document Symbols (Outline)           | Высокое | Низкая    |
| 3   | Formatting                           | Высокое | Средняя   |
| 4   | Context-aware Completion             | Высокое | Средняя   |
| 5   | Hover для alias/constants/properties | Высокое | Низкая    |
| 6   | CI/CD (GitHub Actions)               | Высокое | Низкая    |
| 7   | Тесты LSP функций                    | Высокое | Средняя   |
| 8   | README с скриншотами                 | Среднее | Низкая    |
| 9   | Settings (конфигурация)              | Среднее | Низкая    |
| 10  | Code Actions / Quick Fixes           | Среднее | Средняя   |
| 11  | Rename Symbol                        | Среднее | Средняя   |
| 12  | CHANGELOG                            | Среднее | Низкая    |
| 13  | Watch Expressions (Debug)            | Среднее | Средняя   |
| 14  | Conditional Breakpoints              | Среднее | Низкая    |
| 15  | Debug Console                        | Среднее | Высокая   |
| 16  | Status Bar                           | Низкое  | Низкая    |
| 17  | Code Lens                            | Низкое  | Средняя   |
| 18  | Multi-file validation                | Низкое  | Высокая   |
| 19  | Inline Values (Debug)                | Низкое  | Высокая   |
| 20  | Wiki / Docs Site                     | Низкое  | Высокая   |

---

## Итог

Проект имеет прочный фундамент — рабочий LSP, debug adapter, подсветка, автодополнение. Но для топового расширения не хватает **code intelligence** (навигация, рефакторинг), **глубокой интеграции** (контекстные подсказки, formatting), **надёжности** (тесты, CI), и **полированности** (документация, настройки, UX мелочи).

Первые 6 пунктов из таблицы приоритетов — это 80% ценности при 20% усилий.
