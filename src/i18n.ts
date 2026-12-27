export type ExtensionLocale = "en" | "ru";

let currentLocale: ExtensionLocale = "en";

const messages = {
  en: {
    openIcx: "Open an .icx file to compile",
    compileFailed: "IcX compilation failed. See the IcX output for details.",
    generated: "IcX: generated {count} IC10 file(s) in {directory}",
    resourceEmpty: "Open and compile an IcX file to inspect housing resources.",
    resourceNoOutputs: "IcX compilation produced no housing outputs.",
    resourceLines: "Lines",
    resourceFree: "{count} free",
    noDebugFile: "No IC10 or IcX file specified",
    noActiveEnvironment: "No active IC10 environment file",
    launchFailed: "Could not launch IC10 debugger: {message}",
    launchJsonObsolete:
      "Delete {file}: IC10 debugging no longer requires launch.json and works more reliably without it. Open an IC10, IcX, or environment file and press F5.",
    noChipFile: "No chip file specified in {file}",
    unknownHousing: 'Unknown IcX housing "{name}". Available: {available}',
    noOutputs: "IcX compilation produced no IC10 programs",
    environmentNotFound: 'Environment file not found for "{program}".',
    environmentExpected: "Expected: {file}",
    environmentCreate: 'Create an environment file using the "IC10: Generate Environment" command.',
    ambiguousChip: 'Chip file "{file}" for chip {id} is ambiguous in the workspace.',
    ambiguousMatches: "Matches: {matches}",
    selectExactChip: "Select the exact file in the visual editor's Assigned chip dropdown.",
    chipNotFound: "Chip file not found for chip {id}: {file}",
    checkChipPath: 'Check the "file" path in {file}. Paths are relative to the environment file.',
    pluginWorkspaceTrust: "Device plugins require a trusted workspace.",
    pluginInvalidPath:
      "Device {id} plugin must be a project-relative .cjs path or an absolute path inside the shared download directory: {file}",
    pluginNotFound: "Device {id} plugin not found: {file}",
    pluginInvalidExport: "Device {id} plugin must export a factory function: {file}",
    pluginInvalidInstance: "Device {id} plugin factory must return an object with a tick function: {file}",
    pluginLoadFailed: "Failed to load device {id} plugin {file}: {message}",
    pluginTickFailed: "Device {id} plugin {file} failed during tick: {message}",
    pluginDisposeFailed: "Device {id} plugin {file} failed during dispose: {message}",
    pluginUnknownItem: "Unknown plugin item: {item}",
    environmentInitFailed: "Environment initialization failed",
    noChips: "No chips configured in {file}",
    chipNotAssigned: "Chip {id} is not assigned to a device with IC10 support.",
    assignChip: "Assign the chip in {file} before starting the debugger.",
    errors: "Errors",
    debugLaunchFailed: "Failed to start IC10 debugger: {message}",
    debugExecutionFailed: "Debugger execution failed: {message}",
    pauseBeforeStep: "Pause execution before stepping",
    debugStepFailed: "Debugger step failed: {message}",
    main: "Main",
    registers: "Registers",
    devices: "Devices",
    aliases: "Aliases",
    defines: "Defines",
    stack: "Stack",
    network: "Network",
    chipScope: "{name} (Chip {id})",
    properties: "properties",
    slots: "slots",
    switchedChip: "Switched to chip {id}",
    unknownChip: "Unknown chip: {id}",
    unknownExpression: "Unknown: {expression}",
    undefined: "undefined",
  },
  ru: {
    openIcx: "Откройте файл .icx для компиляции",
    compileFailed: "Не удалось скомпилировать IcX. Подробности находятся на панели вывода IcX.",
    generated: "IcX: создано файлов IC10: {count}. Каталог: {directory}",
    resourceEmpty: "Откройте и скомпилируйте файл IcX, чтобы увидеть ресурсы housing.",
    resourceNoOutputs: "Компиляция IcX не создала выходных housing.",
    resourceLines: "Строки",
    resourceFree: "{count} свободно",
    noDebugFile: "Файл IC10 или IcX не указан",
    noActiveEnvironment: "Нет активного файла окружения IC10",
    launchFailed: "Не удалось запустить отладчик IC10: {message}",
    launchJsonObsolete:
      "Удалите {file}: для отладки IC10 файл launch.json больше не нужен, а без него отладка работает надёжнее. Откройте файл IC10, IcX или окружения и нажмите F5.",
    noChipFile: "В {file} не указан файл чипа",
    unknownHousing: 'Неизвестный housing IcX "{name}". Доступны: {available}',
    noOutputs: "Компиляция IcX не создала ни одной программы IC10",
    environmentNotFound: 'Файл окружения для "{program}" не найден.',
    environmentExpected: "Ожидаемый файл: {file}",
    environmentCreate: 'Создайте файл окружения командой "IC10: Generate Environment".',
    ambiguousChip: 'Файл чипа "{file}" для чипа {id} неоднозначен в рабочей области.',
    ambiguousMatches: "Совпадения: {matches}",
    selectExactChip: "Выберите точный файл в списке Assigned chip визуального редактора.",
    chipNotFound: "Файл чипа {id} не найден: {file}",
    checkChipPath: 'Проверьте путь "file" в {file}. Пути задаются относительно файла окружения.',
    pluginWorkspaceTrust: "Для запуска плагинов устройств необходимо доверенное окружение VS Code.",
    pluginInvalidPath:
      "Плагин устройства {id} должен быть относительным путём к .cjs в проекте или абсолютным путём внутри общей папки загрузок: {file}",
    pluginNotFound: "Плагин устройства {id} не найден: {file}",
    pluginInvalidExport: "Плагин устройства {id} должен экспортировать функцию-фабрику: {file}",
    pluginInvalidInstance: "Фабрика плагина устройства {id} должна возвращать объект с функцией tick: {file}",
    pluginLoadFailed: "Не удалось загрузить плагин {file} устройства {id}: {message}",
    pluginTickFailed: "Ошибка tick плагина {file} устройства {id}: {message}",
    pluginDisposeFailed: "Ошибка dispose плагина {file} устройства {id}: {message}",
    pluginUnknownItem: "Неизвестный предмет плагина: {item}",
    environmentInitFailed: "Не удалось инициализировать окружение",
    noChips: "В {file} не настроено ни одного чипа",
    chipNotAssigned: "Чип {id} не назначен устройству с поддержкой IC10.",
    assignChip: "Назначьте чип в {file} перед запуском отладчика.",
    errors: "Ошибки",
    debugLaunchFailed: "Не удалось запустить отладчик IC10: {message}",
    debugExecutionFailed: "Ошибка выполнения отладчика: {message}",
    pauseBeforeStep: "Приостановите выполнение перед пошаговой отладкой",
    debugStepFailed: "Ошибка шага отладчика: {message}",
    main: "Главный",
    registers: "Регистры",
    devices: "Устройства",
    aliases: "Псевдонимы",
    defines: "Константы",
    stack: "Стек",
    network: "Сеть",
    chipScope: "{name} (чип {id})",
    properties: "свойств",
    slots: "ячеек",
    switchedChip: "Переключено на чип {id}",
    unknownChip: "Неизвестный чип: {id}",
    unknownExpression: "Неизвестно: {expression}",
    undefined: "не определено",
  },
} as const;

export type MessageKey = keyof typeof messages.en;

export function setExtensionLocale(locale?: string): void {
  currentLocale = locale?.toLowerCase().startsWith("ru") ? "ru" : "en";
}

export function extensionLocale(): ExtensionLocale {
  return currentLocale;
}

export function t(key: MessageKey, params: Record<string, string | number> = {}): string {
  const locale = extensionLocale();
  const template: string = messages[locale][key] ?? messages.en[key];
  return template.replace(/\{(\w+)\}/g, (placeholder, name: string) => params[name]?.toString() ?? placeholder);
}
