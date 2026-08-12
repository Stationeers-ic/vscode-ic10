import * as vscode from "vscode";
import en from "./en.json";
import ru from "./ru.json";

let initialized = false;

export async function ensureI18n(): Promise<void> {
  if (initialized) return;

  const { i18n, Languages } = await import("@stationeers-ic/ic10");

  const locale = vscode.env.language || "en";

  await i18n.init({
    lng: locale,
    fallbackLng: "en",
    debug: false,
    resources: {
      ...Languages,
      en: { ...Languages.en, guide: en },
      ru: { ...Languages.ru, guide: ru },
    },
  });

  initialized = true;
}

export function t(key: string): string {
  const { i18n } = require("@stationeers-ic/ic10");
  return i18n.t(`guide.${key}`);
}
