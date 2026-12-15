import { describe, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { App } from "../src/guide/App";
import en from "../src/guide/i18n/en.json";
import ru from "../src/guide/i18n/ru.json";
import { styles } from "../src/guide/styles";

function render(translations: Record<string, string>): string {
  return renderToStaticMarkup(createElement(App, { t: (key) => translations[key] ?? key }));
}

describe("Guide language tabs", () => {
  test("places IC10 and IcX tabs at the top without scripts", () => {
    const html = render(en);
    expect(html.indexOf('id="guide-tab-ic10"')).toBeLessThan(html.indexOf("<h1>"));
    expect(html).toContain('role="tablist"');
    expect(html).toContain('for="guide-tab-ic10"');
    expect(html).toContain('for="guide-tab-icx"');
    expect(html).toContain('class="guide-panel guide-panel--ic10"');
    expect(html).toContain('class="guide-panel guide-panel--icx"');
    expect(html).toMatch(/<input[^>]*id="guide-tab-ic10"[^>]*checked/);
    expect(html).not.toContain("<script");
    expect(styles).toContain("#guide-tab-ic10:checked ~ .guide-panel--ic10");
    expect(styles).toContain("#guide-tab-icx:checked ~ .guide-panel--icx");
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
    expect(english).toContain("Complete example: temperature control");
    expect(russian).toContain("Спецификация языка IcX");
    expect(russian).toContain("Соглашение вызова функций");
    expect(russian).toContain("Отладочная консоль");
    expect(russian).toContain("Прямая и взаимная рекурсия");
    expect(russian).toContain("func add(a, b)");
    expect(russian).toContain("remote Storage via d5");
    expect(russian).toContain("Полный пример: управление температурой");
    expect(english).not.toMatch(/icxSpec[A-Z]/);
    expect(russian).not.toMatch(/icxSpec[A-Z]/);
  });

  test("keeps translation keys synchronized", () => {
    expect(Object.keys(ru).sort()).toEqual(Object.keys(en).sort());
  });
});
