import type { Metadata } from "next";

function host({
  slug,
  customDomain,
}: {
  slug: string;
  customDomain?: string | null;
}) {
  return customDomain
    ? `https://${customDomain}`
    : `https://${slug}.openstatus.dev`;
}

/** A page of the same host, as `listHostPages` returns it. */
interface HostPage {
  slug: string;
  customDomain: string;
  workspaceId: number;
  accessType: string | null;
  allowIndex: boolean;
  defaultLocale: string;
}

/**
 * `hreflang` of a route that every page of a host has: one entry per language,
 * and `x-default` for the page at the host itself. Undefined when the page has
 * no translation. The set is the same whichever page asks, since search engines
 * ignore a link that is not returned.
 */
export function pageLanguages({
  slug,
  path,
  hostPages,
}: {
  slug: string;
  path: string;
  hostPages: HostPage[];
}): Record<string, string> | undefined {
  const self = hostPages.find((page) => page.slug === slug);
  // a gated or unindexed page is not advertised, as in the sitemap
  const listed = hostPages.filter(
    (page) =>
      page.workspaceId === self?.workspaceId &&
      page.allowIndex &&
      page.accessType === "public",
  );

  const byLocale = new Map<string, HostPage>();
  for (const page of listed) {
    // two pages in one language are not translations: the first one stands
    if (!byLocale.has(page.defaultLocale)) {
      byLocale.set(page.defaultLocale, page);
    }
  }
  const translations = [...byLocale.values()];
  if (!self || !translations.includes(self) || translations.length < 2) {
    return undefined;
  }

  const languages: Record<string, string> = {};
  for (const page of translations) {
    const url = `https://${page.customDomain}${path}`;
    languages[page.defaultLocale] = url;
    if (!page.customDomain.includes("/")) languages["x-default"] = url;
  }
  return languages;
}

// Next.js merges `alternates` shallowly, so a deeper segment that sets it
// replaces the parent's entirely — always return the full object.
export function statusPageAlternates({
  slug,
  customDomain,
  path = "",
  languages,
}: {
  slug: string;
  customDomain?: string | null;
  /** The route under the page, e.g. `/events`; empty for the overview. */
  path?: string;
  languages?: Record<string, string>;
}): Metadata["alternates"] {
  const base = host({ slug, customDomain });
  return {
    canonical: `${base}${path}`,
    ...(languages ? { languages } : {}),
    types: {
      "text/markdown": `${base}${path || "/"}.md`,
      "application/json": `${base}/api/status/summary.json`,
    },
  };
}
