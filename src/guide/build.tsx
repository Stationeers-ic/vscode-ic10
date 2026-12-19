import { mkdirSync, writeFileSync } from "node:fs";

import { renderToString } from "react-dom/server";

import { App } from "./App";
import en from "./i18n/en.json";
import ru from "./i18n/ru.json";
import { styles } from "./styles";

function renderGuide(locale: string, translations: Record<string, string>): string {
  const t = (key: string) => translations[key] ?? key;
  const body = renderToString(<App t={t} />);
  return `<!DOCTYPE html>
<html lang="${locale}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${t("title")}</title>
  <style>${styles}</style>
</head>
<body>
${body}
</body>
</html>`;
}

mkdirSync("out/guide", { recursive: true });
writeFileSync("out/guide/en.html", renderGuide("en", en as Record<string, string>));
writeFileSync("out/guide/ru.html", renderGuide("ru", ru as Record<string, string>));
console.log("Guide built: out/guide/en.html, out/guide/ru.html");
