import type { Metadata } from "next";
import type { Locale } from "next-intl";
import { getExtracted } from "next-intl/server";

import { HydrateClient, getQueryClient, trpc } from "@/lib/trpc/server";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getExtracted({ locale });
  return { title: t("Manage subscription") };
}

export default async function Layout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ token: string; domain: string }>;
}) {
  const { token, domain } = await params;
  const queryClient = getQueryClient();
  await queryClient.prefetchQuery(
    trpc.statusPage.getSubscriptionByToken.queryOptions({
      token,
      slug: domain,
    }),
  );
  return <HydrateClient>{children}</HydrateClient>;
}
