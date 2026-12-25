import { type Locale, locales } from "@/i18n/config";

/**
 * The host's page in another language, out of `pageLanguages`. `current` is
 * the language of the page asking.
 */
export function otherLanguagePage(
  languages: Record<string, string> | undefined,
  current: string,
): { locale: Locale; url: string } | undefined {
  for (const locale of locales) {
    const url = languages?.[locale];
    if (locale !== current && url) return { locale, url };
  }
  return undefined;
}

/** The other language's history, on the tab being read; the first is unnamed. */
export function otherLanguageHistory(url: string, tab: string) {
  return `${url}/events${tab === "maintenances" ? "?tab=maintenances" : ""}`;
}
