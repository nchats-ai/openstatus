import type { Metadata } from "next";
import type { Locale } from "next-intl";
import { getExtracted } from "next-intl/server";

import { statusPageAlternatesMetadata } from "@/lib/alternates-metadata";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ domain: string; locale: Locale }>;
}): Promise<Metadata> {
  const { domain, locale } = await params;
  const t = await getExtracted({ locale });
  return {
    ...(await statusPageAlternatesMetadata({
      domain,
      path: "/events",
      translated: true,
    })),
    title: t("History"),
  };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
