import * as Sentry from "@sentry/nextjs";
import type { AbstractIntlMessages } from "next-intl";

import { type Locale, defaultLocale } from "@/i18n/config";

import fallbackMessages from "../../messages/en.json";

export interface AddressMessages {
  locale: Locale;
  messages: AbstractIntlMessages;
}

/**
 * The messages of a screen that has no page to ask. They come with the default
 * language's when the address's own cannot be fetched, so it never stays empty.
 */
export async function loadAddressMessages(
  locale: Locale,
  load: (name: Locale) => Promise<{ default: AbstractIntlMessages }> = (name) =>
    import(`../../messages/${name}.json`),
): Promise<AddressMessages> {
  try {
    return { locale, messages: (await load(locale)).default };
  } catch (error) {
    Sentry.captureException(error);
    return { locale: defaultLocale, messages: fallbackMessages };
  }
}
