import { type Locale, defaultLocale, locales } from "@/i18n/config";

/** The first of the app's languages the browser asks for, by its weights. */
export function preferredLocale(acceptLanguage: string | null): Locale {
  const asked = (acceptLanguage ?? "").split(",").map((entry) => {
    const [tag = "", ...parameters] = entry.trim().toLowerCase().split(";");
    const weight = parameters.find((value) => value.trim().startsWith("q="));
    return {
      language: tag.split("-")[0],
      weight: weight ? Number(weight.trim().slice(2)) : 1,
    };
  });
  const [best] = asked
    .filter(({ weight }) => weight > 0)
    .sort((a, b) => b.weight - a.weight)
    .flatMap(({ language }) => locales.filter((value) => value === language));
  return best ?? defaultLocale;
}
