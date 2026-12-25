import type { RouterOutputs } from "@openstatus/api";
import { resolveClientIp } from "@openstatus/services/page-access";
import { getPublicStatusPageIndexing } from "@openstatus/services/public-status-page";
import { cookies, headers } from "next/headers";
import { type NextRequest, NextResponse } from "next/server";

import { getBaseUrl } from "@/lib/base-url";
import { stripHostPort } from "@/lib/domain";
import { computeETag, isNotModified } from "@/lib/http/etag";
import { findMountedPage } from "@/lib/mounted-page";
import { resolveGate } from "@/lib/proxy/resolve-gate";
import { withinReadLimit } from "@/lib/read-limit";
import { resolveRoute } from "@/lib/resolve-route";
import { getQueryClient, trpc } from "@/lib/trpc/server";

type Page = NonNullable<RouterOutputs["statusPage"]["get"]>;

const JSON_CONTENT_TYPE = "application/json; charset=utf-8";

export function jsonError(status: number, error: string) {
  return new NextResponse(JSON.stringify({ error }), {
    status,
    headers: { "Content-Type": JSON_CONTENT_TYPE },
  });
}

/**
 * Serves a JSON representation of a status page from an `/api` route. These
 * routes skip the proxy (its matcher excludes `/api`), so the page is resolved
 * and every gate re-checked here: one place, so each JSON surface applies the
 * same access rules and never inherits a public cache TTL on a gated page.
 *
 * `publicHeaders` are added only when the page is public. Anything that widens
 * who can read the response (CORS) belongs there, never on a gated page.
 */
export async function respondWithPageJson(
  request: NextRequest,
  options: {
    /** Slug from a path-based URL (`/{slug}/summary.json`), else null. */
    pathSlug: string | null;
    /** Whether `pathSlug` may name a page under a path of the host. */
    namesMountedPage: boolean;
    render: (page: Page, baseUrl: string) => unknown;
    publicHeaders?: Record<string, string>;
  },
) {
  const url = new URL(request.url);
  // Strip the port: custom-domain lookups exact-match the port-less
  // page.customDomain (parity with sitemap.ts / robots.ts).
  const host = stripHostPort(request.headers.get("x-forwarded-host"));
  // Host-keyed deploys (subdomain/custom domain) resolve from the host; a
  // path-based deploy carries the slug in the URL (`{slug}/summary.json`),
  // so feed it through resolveRoute as the pathname prefix.
  const route = resolveRoute({
    host,
    urlHost: host ?? url.host,
    pathname: options.pathSlug ? `/${options.pathSlug}` : "/",
  });
  if (!route) return jsonError(404, "Not Found");

  // on a host-keyed deploy, `pathSlug` can name a page under a path of the host
  const mounted =
    options.namesMountedPage &&
    route.type === "hostname" &&
    route.localeExplicit
      ? await withinReadLimit(findMountedPage(route.prefix, route.locale))
      : null;
  const row =
    mounted ??
    (await withinReadLimit(
      getPublicStatusPageIndexing({ input: { slug: route.prefix } }),
    ));
  if (!row) return jsonError(404, "Not Found");

  // A custom domain names its page by itself: with any other first segment, its
  // own host included, this would be a second address for the same data.
  if (
    !mounted &&
    options.pathSlug &&
    route.type === "hostname" &&
    row.customDomain
  ) {
    return jsonError(404, "Not Found");
  }

  const queryClient = getQueryClient();
  const data = await queryClient.fetchQuery(
    trpc.statusPage.get.queryOptions({
      slug: row.slug,
      pw: url.searchParams.get("pw"),
    }),
  );
  if (!data) return jsonError(404, "Not Found");

  const headerStore = await headers();
  const cookieStore = await cookies();
  const clientIp = resolveClientIp(headerStore);
  const gate = await resolveGate({
    page: data,
    queryClient,
    url,
    cookieStore,
    clientIp,
  });
  if (!gate.ok) return jsonError(gate.status, gate.body);

  const baseUrl = getBaseUrl({
    slug: data.slug,
    customDomain: data.customDomain ?? undefined,
  });

  const body = JSON.stringify(options.render(data, baseUrl));
  const etag = computeETag(body);
  const isPublic = data.accessType === "public";
  const responseHeaders = {
    "Content-Type": JSON_CONTENT_TYPE,
    "Cache-Control": isPublic
      ? "public, max-age=30, stale-while-revalidate=60"
      : "private, no-store",
    ETag: etag,
    ...(isPublic ? options.publicHeaders : undefined),
  };

  if (isNotModified(request, etag)) {
    return new NextResponse(null, { status: 304, headers: responseHeaders });
  }
  return new NextResponse(body, { status: 200, headers: responseHeaders });
}
