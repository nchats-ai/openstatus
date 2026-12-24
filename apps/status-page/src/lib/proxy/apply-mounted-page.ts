import type { Page } from "@openstatus/db/src/schema";

import { defaultLocale, locales } from "@/i18n/config";
import { applyPageSlugPrefix } from "@/lib/proxy/apply-page-slug-prefix";
import type { ResolvedRoute } from "@/lib/resolve-route";

/**
 * Route of a page under a path. The path segment is the page rather than a
 * language choice, so the page speaks its default locale and the remaining
 * segments are its own.
 */
export function applyMountedPage(
  route: ResolvedRoute,
  page: Pick<Page, "slug" | "defaultLocale">,
): ResolvedRoute {
  const locale =
    locales.find((value) => value === page.defaultLocale) ?? defaultLocale;
  return applyPageSlugPrefix(
    { ...route, locale, localeExplicit: false, mountPath: route.locale },
    page,
  );
}

/**
 * Request header that marks the rewrite below. `/api` is out of the proxy's
 * reach, so without it `/api/status/en/<file>` would be a second address of
 * `/en/api/status/<file>`. It is no access check: both serve the same page.
 */
export const MOUNT_PATH_HEADER = "x-mount-path";

/**
 * The status JSON of a page under a path: `/en/api/status/<file>` is served by
 * `/api/status/en/<file>`. Null for everything else, so nothing more under
 * `/en/api` becomes reachable.
 */
export function mountedStatusApiPath(route: ResolvedRoute): string | null {
  const [, , , api, status, file, ...rest] = route.rewritePath.split("/");
  if (!route.mountPath || api !== "api" || status !== "status") return null;
  if (!file || rest.length > 0) return null;
  return `/api/status/${route.mountPath}/${file}`;
}
