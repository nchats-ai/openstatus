import { withoutQueryParams } from "@openstatus/utils/src/query-error";
import type { NextRequest } from "next/server";

import {
  matchEndpoint,
  toStatus,
  toSummary,
  toUnresolvedIncidents,
} from "@/content/status-json";
import { jsonError, respondWithPageJson } from "@/lib/http/page-json-response";
import { unavailable } from "@/lib/http/unavailable";
import { MOUNT_PATH_HEADER } from "@/lib/proxy/apply-mounted-page";

// trpc httpBatchLink needs Node, matching the markdown route.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ path?: string[] }> },
) {
  try {
    const { path = [] } = await params;
    const matched = matchEndpoint(path);
    if (!matched) return jsonError(404, "Not Found");
    const { endpoint, slug } = matched;

    return await respondWithPageJson(request, {
      pathSlug: slug,
      namesMountedPage: request.headers.get(MOUNT_PATH_HEADER) === slug,
      render: (page, baseUrl) =>
        endpoint === "status"
          ? toStatus(page, baseUrl)
          : endpoint === "incidents"
            ? toUnresolvedIncidents(page, baseUrl)
            : toSummary(page, baseUrl),
    });
  } catch (error) {
    console.error(
      "Error serving status-page status JSON:",
      withoutQueryParams(error),
    );
    return unavailable("json");
  }
}
