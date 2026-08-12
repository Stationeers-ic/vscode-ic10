import { Languages } from "@stationeers-ic/ic10";
import i18next from "i18next";
import * as vscode from "vscode";
import en from "./en.json";
import ru from "./ru.json";

const guideI18n = i18next.createInstance();

let initialized = false;

export async function ensureI18n(): Promise<void> {
  if (initialized) return;
  const locale = vscode.env.language || "en";

  await guideI18n.init({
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
  if (!initialized) {
    return key;
  }
  return guideI18n.t(`guide.${key}`) as string;
}
