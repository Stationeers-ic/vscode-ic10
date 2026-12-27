import { describe, expect, test } from "bun:test";
import * as fs from "node:fs";
import * as path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { App } from "../src/guide/App";
import en from "../src/guide/i18n/en.json";
import ru from "../src/guide/i18n/ru.json";
import { styles } from "../src/guide/styles";

const changelog = fs.readFileSync(path.join(__dirname, "..", "CHANGELOG.md"), "utf8");
const englishSpecification = fs.readFileSync(path.join(__dirname, "..", "src/guide/content/IC10_LANGUAGE.md"), "utf8");
const russianSpecification = fs.readFileSync(
  path.join(__dirname, "..", "src/guide/content/IC10_LANGUAGE_ru.md"),
  "utf8",
);

function render(translations: Record<string, string>, ic10Specification = englishSpecification): string {
  return renderToStaticMarkup(
    createElement(App, { t: (key) => translations[key] ?? key, ic10Specification, changelog }),
  );
}

describe("Guide language tabs", () => {
  test("places all guide tabs at the top without scripts", () => {
    const html = render(en);
    expect(html.indexOf('id="guide-tab-ic10"')).toBeLessThan(html.indexOf("<h1>"));
    expect(html).toContain('role="tablist"');
    for (const tab of ["ic10", "plugin-development", "icx", "ic10-specification", "changelog"]) {
      expect(html).toContain(`for="guide-tab-${tab}"`);
      expect(html).toContain(`guide-panel--${tab}`);
      expect(styles).toContain(`#guide-tab-${tab}:checked ~ .guide-panel--${tab}`);
    }
    expect(html).toMatch(/<input[^>]*id="guide-tab-ic10"[^>]*checked/);
    expect(html).not.toContain("<script");
  });

  test("renders the complete IcX specification in English and Russian", () => {
    const english = render(en);
    const russian = render(ru);
    expect(english).toContain("IcX Language Specification");
    expect(english).toContain("Function calling convention");
    expect(english).toContain("Debug console");
    expect(english).toContain("use defines");
    expect(english).toContain("func add(a, b)");
    expect(english).toContain("remote Storage via d5");
    expect(english).toContain("const maxTemperature = 373.15");
    expect(english).toContain("var samples = [d0.Temperature, d1.Temperature, d2.Temperature]");
    expect(english).toContain("Network ports, discovery and checks");
    expect(english).toContain("network(db, dataPort).hasDevice(index)");
    expect(english).toContain("Network channel reads/writes, device discovery, and channel checks");
    expect(english).toContain("Complete example: temperature control");
    expect(russian).toContain("Спецификация языка IcX");
    expect(russian).toContain("Соглашение вызова функций");
    expect(russian).toContain("Отладочная консоль");
    expect(russian).toContain("Прямая и взаимная рекурсия");
    expect(russian).toContain("func add(a, b)");
    expect(russian).toContain("remote Storage via d5");
    expect(russian).toContain("Сетевые порты, обнаружение устройств и проверки");
    expect(russian).toContain("network(db, dataPort).hasDevice(index)");
    expect(russian).toContain("Полный пример: управление температурой");
    expect(english).not.toMatch(/icxSpec[A-Z]/);
    expect(russian).not.toMatch(/icxSpec[A-Z]/);
  });

  test("renders the localized IC10 specification and versioned changelog", () => {
    const english = render(en);
    const russian = render(ru, russianSpecification);

    expect(english).toContain("IC10: Complete Specification of the Stationeers In-Game Language");
    expect(english).toContain('id="11-complete-instruction-reference"');
    expect(english).toContain('href="#1-quick-start"');
    expect(english).toContain("alias Sensor d0");
    expect(english).toContain("<table>");
    expect(russian).toContain("IC10: полная спецификация игрового языка Stationeers");
    expect(russian).toContain('id="11-полный-справочник-инструкций"');
    expect(english).toContain("Changelog");
    expect(english).toContain("[3.1.11] - 2026-12-19");
    expect(english).toContain("[3.1.10] - 2026-12-19");
    expect(english).toContain("Remove the old launch.json");
    expect(russian).toContain("Удалите старый launch.json");
  });

  test("renders the complete plugin development guide in English and Russian", () => {
    const english = render(en);
    const russian = render(ru);

    expect(english).toContain('id="plugin-development"');
    expect(english).toContain('aria-labelledby="guide-tab-label-plugin-development"');
    expect(english).toContain("Plugin Development");
    expect(english).toContain("Minimal plugin file");
    expect(english).toContain("Safe device API");
    expect(english).toContain("Publish to the official catalog");
    expect(english).toContain("module.exports = ()");
    expect(english).toContain("recommendedDevices");
    expect(english).toContain("ItemSteelIngot");
    expect(english).toContain("slot.putItem");
    expect(english).toContain("setTimeout");

    expect(russian).toContain("Разработка плагинов");
    expect(russian).toContain("Минимальный файл плагина");
    expect(russian).toContain("Безопасный API устройства");
    expect(russian).toContain("Публикация в официальный каталог");
    expect(russian).toContain("Решение проблем");
    expect(russian).toContain("bun run catalog");
    expect(english).not.toMatch(/pluginDev[A-Z]/);
    expect(russian).not.toMatch(/pluginDev[A-Z]/);
  });

  test("keeps translation keys synchronized", () => {
    expect(Object.keys(ru).sort()).toEqual(Object.keys(en).sort());
  });
});
