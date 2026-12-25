"use client";

import { useQuery } from "@tanstack/react-query";
import { useExtracted, useLocale } from "next-intl";
import { useParams } from "next/navigation";

import { BoardFoot } from "@/components/content/board/chrome";
import { Footer } from "@/components/nav/footer";
import { useStatusPage } from "@/components/status-page/floating-button";
import { useEmbed } from "@/hooks/use-embed";
import { zoneName } from "@/lib/formatter";
import { SOURCE_URL } from "@/lib/source-url";
import { useTRPC } from "@/lib/trpc/client";

export function BoardFooter() {
  const { domain } = useParams<{ domain: string }>();
  const trpc = useTRPC();
  const { data: page, dataUpdatedAt } = useQuery({
    ...trpc.statusPage.get.queryOptions({ slug: domain }),
  });
  const embed = useEmbed();
  const t = useExtracted();
  const locale = useLocale();
  // the zone the page's days and timestamps render in, not the viewer's
  const { timezone } = useStatusPage();

  // an embed keeps the footer it had
  if (embed.mode) return <Footer />;
  if (!page) return null;

  const fetched = new Date(dataUpdatedAt);

  return (
    <BoardFoot
      owner={`© ${fetched.getUTCFullYear()} nchats`}
      siteHref="https://nchats.ai"
      siteLabel="nchats.ai"
      sourceHref={SOURCE_URL}
      sourceLabel={t("Source code")}
      zone={
        timezone === "UTC"
          ? t("Times in UTC")
          : zoneName(timezone, locale, fetched)
      }
    />
  );
}
