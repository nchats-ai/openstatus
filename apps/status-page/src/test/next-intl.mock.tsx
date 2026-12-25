// Test double for next-intl, swapped in via --import-map: `useExtracted` only
// works after the next-intl compiler rewrites call sites. Interpolates `{name}`
// into the English source string, which is all the app's messages use. A test
// that sets `catalog` gets that catalog's words instead, found by the id the
// compiler would have given the source.
import { createHash } from "node:crypto";

import type { ReactNode } from "react";

export const intlState: {
  locale: string;
  catalog?: Record<string, string>;
} = { locale: "en" };

function translate(source: string) {
  const { catalog } = intlState;
  if (!catalog) return source;
  const id = createHash("sha512")
    .update(source)
    .digest("base64url")
    .slice(0, 6);
  const message = catalog[id];
  if (message === undefined) throw new Error(`No message for "${source}"`);
  return message;
}

function interpolate(message: string, values?: Record<string, unknown>) {
  if (!values) return message;
  return message.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in values ? String(values[key]) : match,
  );
}

export function useExtracted() {
  return (message: string, values?: Record<string, unknown>) =>
    interpolate(translate(message), values);
}

export function useLocale() {
  return intlState.locale;
}

export function hasLocale<T extends string>(
  locales: readonly T[],
  locale: unknown,
): locale is T {
  return locales.includes(locale as T);
}

export function NextIntlClientProvider({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
