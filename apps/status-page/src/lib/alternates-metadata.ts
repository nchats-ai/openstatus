import * as Sentry from "@sentry/nextjs";
import type { Metadata } from "next";

import { pageLanguages, statusPageAlternates } from "./alternates";
import { listHostPages } from "./mounted-page";
import { splitPageAddress } from "./page-address";
import { getQueryClient, trpc } from "./trpc/server";

/** `pageLanguages` of a page, over the pages of its host. */
export async function hostPageLanguages(
  page: { slug: string; customDomain: string | null },
  path = "",
): Promise<Record<string, string> | undefined> {
  if (!page.customDomain) return undefined;
  try {
    return pageLanguages({
      slug: page.slug,
      path,
      hostPages: await listHostPages(splitPageAddress(page.customDomain).host),
    });
  } catch (error) {
    // the other language is an extra: the page stands without its link
    Sentry.captureException(error);
    return undefined;
  }
}

export async function statusPageAlternatesMetadata({
  domain,
  path,
  translated = false,
}: {
  domain: string;
  path?: string;
  /** A route every page has. A report or a monitor belongs to one page only. */
  translated?: boolean;
}): Promise<Metadata> {
  const page = await getQueryClient().fetchQuery(
    trpc.statusPage.get.queryOptions({ slug: domain }),
  );
  if (!page) return {};
  return {
    alternates: statusPageAlternates({
      slug: page.slug,
      customDomain: page.customDomain,
      path,
      languages: translated ? await hostPageLanguages(page, path) : undefined,
    }),
  };
}
