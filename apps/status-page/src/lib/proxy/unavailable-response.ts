import { type NextRequest, NextResponse } from "next/server";

import { UNAVAILABLE, unavailable } from "@/lib/http/unavailable";
import { resolveRoute } from "@/lib/resolve-route";

import { detectMarkdown } from "./detect-markdown";
import { preferredLocale } from "./preferred-locale";

/** A slug takes no underscore, so no page can live at this address. */
const UNAVAILABLE_PATH = "/_unavailable";

/** What an address outside the visitor's pages answers with, or null for a page. */
function dataKind(rewritePath: string): "json" | "text" | null {
  const [, , , section, type] = rewritePath.split("/");
  switch (section) {
    case "api":
      return "json";
    case "feed":
      return type === "json" ? "json" : "text";
    case "badge":
    case "llms.txt":
      return "text";
    default:
      return null;
  }
}

/**
 * The answer when a page could not be looked up. It knows only the request: not
 * whether there is a page, nor its gate or language.
 */
export function unavailableResponse(req: NextRequest): NextResponse {
  const accept = req.headers.get("accept");
  const { wantsMarkdown, pathname } = detectMarkdown({
    pathname: req.nextUrl.pathname,
    accept,
  });
  const route = resolveRoute({
    host: req.headers.get("x-forwarded-host"),
    urlHost: req.nextUrl.host,
    pathname,
  });

  const kind = route && dataKind(route.rewritePath);
  if (kind) return unavailable(kind);

  // A click inside an open page asks for data too: refused, the browser loads
  // the address itself and gets the page below.
  const wantsPage =
    !wantsMarkdown &&
    (req.method === "GET" || req.method === "HEAD") &&
    accept?.toLowerCase().includes("text/html");
  if (!wantsPage) return unavailable("text");

  const locale = route?.localeExplicit
    ? route.locale
    : preferredLocale(req.headers.get("accept-language"));
  return NextResponse.rewrite(
    new URL(`${UNAVAILABLE_PATH}/${locale}`, req.url),
    UNAVAILABLE,
  );
}
