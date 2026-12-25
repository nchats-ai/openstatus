import { type Locale, defaultLocale, locales } from "@/i18n/config";

/**
 * A page can live under a path of another page's host: its stored address is
 * then `status.acme.com/en`. The path is one segment and one of the app's
 * locales; `status.acme.com` stays the address of the host's own page.
 */
export interface PageAddress {
  host: string;
  path: Locale | null;
}

function isLocale(value: string | undefined): value is Locale {
  return (locales as readonly (string | undefined)[]).includes(value);
}

export function splitPageAddress(
  address: string | null | undefined,
): PageAddress {
  const value = (address ?? "").toLowerCase();
  const [host = "", segment, ...rest] = value.split("/");
  // a host without a dot is a slug, which must not take a path
  if (host.includes(".") && rest.length === 0 && isLocale(segment)) {
    return { host, path: segment };
  }
  return { host: value, path: null };
}

/** `/en` for a page under a path, else "". */
export function mountPathOf(address: string | null | undefined): string {
  const { path } = splitPageAddress(address);
  return path ? `/${path}` : "";
}

/** Where a "home" link goes on a screen that has no page to ask, e.g. a 404. */
export function localeHome(pathname: string): string {
  const segment = pathname.split("/")[1]?.toLowerCase();
  return isLocale(segment) ? `/${segment}` : "/";
}

/**
 * The language of a screen that has no page to ask: the one the address names,
 * else the one its route was matched under.
 */
export function addressLocale(home: string, routeLocale?: string): Locale {
  const named = home.slice(1);
  if (isLocale(named)) return named;
  return isLocale(routeLocale) ? routeLocale : defaultLocale;
}

/** A path of this page, whose prefix is empty on a host of its own. */
export function pageHref(prefix: string, path: string) {
  return `${prefix ? `/${prefix}` : ""}${path}`;
}
