import type { Metadata } from "next";
import type { Locale } from "next-intl";
import { notFound } from "next/navigation";

import { statusPageAlternatesMetadata } from "@/lib/alternates-metadata";
import { notFoundTitle } from "@/lib/not-found-title";
import { HydrateClient, getQueryClient, trpc } from "@/lib/trpc/server";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string; domain: string; locale: Locale }>;
}): Promise<Metadata> {
  const { id, domain, locale } = await params;
  const numericId = Number(id);
  if (Number.isNaN(numericId)) return { title: await notFoundTitle(locale) };
  const queryClient = getQueryClient();
  const maintenanceQuery = trpc.statusPage.getMaintenance.queryOptions({
    id: numericId,
    slug: domain,
  });
  // a failed read leaves the page's own title
  await queryClient.prefetchQuery(maintenanceQuery);
  const event = queryClient.getQueryData(maintenanceQuery.queryKey);
  if (event === null) return { title: await notFoundTitle(locale) };
  return {
    ...(await statusPageAlternatesMetadata({
      domain,
      path: `/events/maintenance/${numericId}`,
    })),
    ...(event ? { title: event.title } : {}),
  };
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
