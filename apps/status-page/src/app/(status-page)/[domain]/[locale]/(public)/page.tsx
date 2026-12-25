import { parsePageConfiguration } from "@openstatus/services/page";
import type { Metadata } from "next";
import type { SearchParams } from "nuqs/server";

import { statusPageAlternatesMetadata } from "@/lib/alternates-metadata";
import { HydrateClient, getQueryClient, trpc } from "@/lib/trpc/server";
import { uptimeInput } from "@/lib/uptime-input";

import { Client } from "./client";
import { embedSearchParamsCache } from "./search-params";

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ domain: string }>;
  searchParams: Promise<SearchParams>;
}): Promise<Metadata> {
  const { embed } = await embedSearchParamsCache.parse(searchParams);
  if (embed.mode) {
    return { robots: { index: false, follow: false } };
  }
  const { domain } = await params;
  return statusPageAlternatesMetadata({ domain, translated: true });
}

// NOTE: a server component that reads embed state without receiving
// `searchParams` as a prop needs the cache parsed before it renders.
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ domain: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const { domain } = await params;
  const { embed } = await embedSearchParamsCache.parse(searchParams);
  const queryClient = getQueryClient();
  const page = await queryClient.fetchQuery(
    trpc.statusPage.get.queryOptions({ slug: domain }),
  );

  // so the first paint is the home with its data. A failed read is not thrown:
  // the client asks again and says so if it fails too.
  const componentsShown = !embed.mode || embed.sections.includes("components");
  if (componentsShown && page && page.pageComponents.length > 0) {
    const config = parsePageConfiguration(page.configuration);
    await queryClient.prefetchQuery(
      trpc.statusPage.getUptime.queryOptions(
        uptimeInput(domain, page, {
          cardType: config.value,
          barType: config.type,
          days: config.days,
        }),
      ),
    );
  }

  return (
    <HydrateClient>
      <Client />
    </HydrateClient>
  );
}
