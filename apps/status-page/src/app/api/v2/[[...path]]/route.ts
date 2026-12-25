import { withoutQueryParams } from "@openstatus/utils/src/query-error";
import type { NextRequest } from "next/server";

import { matchV2Endpoint, toStatuspageV2 } from "@/content/statuspage-v2";
import { jsonError, respondWithPageJson } from "@/lib/http/page-json-response";
import { unavailable } from "@/lib/http/unavailable";

// trpc httpBatchLink needs Node, matching the markdown route.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Statuspage serves these to any origin, and status widgets read them from the
// browser. Applied to public pages only: on an IP-restricted page a wildcard
// would let any site read the response through a visitor inside the range.
const PUBLIC_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  Vary: "Accept",
};

/**
 * Atlassian Statuspage's public API v2 paths (`/api/v2/summary.json`, …), so
 * tools that poll a Statuspage keep working after a migration.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ path?: string[] }> },
) {
  try {
    const { path = [] } = await params;
    const matched = matchV2Endpoint(path);
    if (!matched) return jsonError(404, "Not Found");

    return await respondWithPageJson(request, {
      pathSlug: matched.slug,
      // the proxy serves nothing at `/en/api/v2`, so this is its only address
      namesMountedPage: true,
      render: (page, baseUrl) =>
        toStatuspageV2(matched.endpoint, page, baseUrl),
      publicHeaders: PUBLIC_HEADERS,
    });
  } catch (error) {
    console.error(
      "Error serving Statuspage v2 JSON:",
      withoutQueryParams(error),
    );
    return unavailable("json");
  }
}
