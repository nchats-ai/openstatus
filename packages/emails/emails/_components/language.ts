/** The language of an email, chosen by the status page's default language. */
export type EmailLanguage = "en" | "pt-BR";

export function emailLanguage(pageLocale?: string | null): EmailLanguage {
  return pageLocale === "pt" ? "pt-BR" : "en";
}
