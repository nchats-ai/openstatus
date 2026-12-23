import type { Metadata } from "next";

import { pageLanguages, statusPageAlternates } from "./alternates";
import { listHostPages } from "./mounted-page";
import { splitPageAddress } from "./page-address";
import { getQueryClient, trpc } from "./trpc/server";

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
      languages:
        translated && page.customDomain
          ? pageLanguages({
              slug: page.slug,
              path: path ?? "",
              hostPages: await listHostPages(
                splitPageAddress(page.customDomain).host,
              ),
            })
          : undefined,
    }),
  };
}
