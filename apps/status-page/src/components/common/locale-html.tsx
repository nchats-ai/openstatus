"use client";

import { useParams } from "next/navigation";

import { defaultLocale, locales } from "@/i18n/config";

/**
 * `<html>` in the language of the page. The root layout sits above the
 * `[locale]` segment, and `getLocale()` there would read the request headers and
 * make every route dynamic; a client component sees the segment for free.
 */
export function LocaleHtml(props: Omit<React.ComponentProps<"html">, "lang">) {
  const params = useParams<{ locale?: string }>();
  const lang =
    locales.find((locale) => locale === params.locale) ?? defaultLocale;
  return <html lang={lang} {...props} />;
}
