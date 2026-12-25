import type { Locale } from "next-intl";
import { getExtracted } from "next-intl/server";

/**
 * The tab's title of an address that answers with the 404. Its layout sets it:
 * Next does not take one from a `not-found` file below the root.
 */
export async function notFoundTitle(locale: Locale): Promise<string> {
  const t = await getExtracted({ locale });
  return t("Page not found");
}
