import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { statusPageAlternatesMetadata } from "@/lib/alternates-metadata";
import { HydrateClient, getQueryClient, trpc } from "@/lib/trpc/server";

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
    path: `/events/report/${numericId}`,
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

  const queryClient = getQueryClient();
  const reportQuery = trpc.statusPage.getReport.queryOptions({
    id: numericId,
    slug: domain,
  });
  await queryClient.prefetchQuery(reportQuery);
  // null: no such report on this page. A failed query leaves undefined, and the
  // browser asks again.
  if (queryClient.getQueryData(reportQuery.queryKey) === null) {
    return notFound();
  }
  return <HydrateClient>{children}</HydrateClient>;
}
