import type { Metadata } from "next";
import type { Locale } from "next-intl";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";

import { statusPageAlternatesMetadata } from "@/lib/alternates-metadata";
import { getQueryClient, trpc } from "@/lib/trpc/server";

async function isPublicMonitor(domain: string, id: number) {
  const page = await getQueryClient().fetchQuery(
    trpc.statusPage.get.queryOptions({ slug: domain }),
  );
  return Boolean(page?.monitors.some((m) => m.id === id && m.public));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string; domain: string; locale: Locale }>;
}): Promise<Metadata> {
  const { id, domain, locale } = await params;
  const numericId = Number(id);
  if (!(await isPublicMonitor(domain, numericId))) {
    const t = await getExtracted({ locale });
    return { title: t("Monitor not found") };
  }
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

  if (!(await isPublicMonitor(domain, numericId))) {
    return notFound();
  }

  // NOTE: we are not prefetching the `statusPage.getMonitor` query as we want to lazy load it
  // mainly because it's data from tinybird and we don't want to prefetch it (like the uptime data from the homepage)

  return children;
}
