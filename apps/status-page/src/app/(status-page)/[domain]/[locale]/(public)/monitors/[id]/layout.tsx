import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { statusPageAlternatesMetadata } from "@/lib/alternates-metadata";
import { getQueryClient, trpc } from "@/lib/trpc/server";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string; domain: string }>;
}): Promise<Metadata> {
  const { id, domain } = await params;
  const numericId = Number(id);
  if (Number.isNaN(numericId)) return {};
  return statusPageAlternatesMetadata({
    domain,
    path: `/monitors/${numericId}`,
  });
}

export default async function Layout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string; domain: string }>;
}) {
  const { id, domain } = await params;
  const numericId = Number(id);

  if (Number.isNaN(numericId)) {
    return notFound();
  }

  const page = await getQueryClient().fetchQuery(
    trpc.statusPage.get.queryOptions({ slug: domain }),
  );
  if (!page?.monitors.some((m) => m.id === numericId && m.public)) {
    return notFound();
  }

  // NOTE: we are not prefetching the `statusPage.getMonitor` query as we want to lazy load it
  // mainly because it's data from tinybird and we don't want to prefetch it (like the uptime data from the homepage)

  return children;
}
