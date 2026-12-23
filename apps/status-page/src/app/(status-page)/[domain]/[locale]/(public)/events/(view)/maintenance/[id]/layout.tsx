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
    path: `/events/maintenance/${numericId}`,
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
  const maintenanceQuery = trpc.statusPage.getMaintenance.queryOptions({
    id: numericId,
    slug: domain,
  });
  await queryClient.prefetchQuery(maintenanceQuery);
  // null: no such maintenance on this page. A failed query leaves undefined, and
  // the browser asks again.
  if (queryClient.getQueryData(maintenanceQuery.queryKey) === null) {
    return notFound();
  }
  return <HydrateClient>{children}</HydrateClient>;
}
