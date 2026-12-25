"use client";

import { useQuery } from "@tanstack/react-query";
import { useExtracted } from "next-intl";
import { useParams, usePathname } from "next/navigation";
import { useQueryState } from "nuqs";

import { searchParamsParsers } from "@/app/(status-page)/[domain]/[locale]/(public)/events/(list)/search-params";
import {
  BoardBrand,
  BoardControls,
  BoardLanguageLink,
  BoardNav,
  BoardTop,
} from "@/components/content/board/chrome";
import { BoardThemeMenu } from "@/components/content/board/theme-menu";
import { useEmbed } from "@/hooks/use-embed";
import { usePathnamePrefix } from "@/hooks/use-pathname-prefix";
import { localeTranslations } from "@/i18n/config";
import { otherLanguageHistory, otherLanguagePage } from "@/lib/other-language";
import { pageHref } from "@/lib/page-address";
import { useTRPC } from "@/lib/trpc/client";

export function Header({
  languages,
}: {
  /** The host's page in each of its languages, when it has more than one. */
  languages?: Record<string, string>;
}) {
  const t = useExtracted();
  const trpc = useTRPC();
  const { domain } = useParams<{ domain: string }>();
  const { data: page } = useQuery({
    ...trpc.statusPage.get.queryOptions({ slug: domain }),
  });
  const pathname = usePathname();
  const prefix = usePathnamePrefix();
  const embed = useEmbed();
  const [tab] = useQueryState("tab", searchParamsParsers.tab);
  // an embed has no header of ours
  if (embed.mode) return null;

  const status = {
    key: "status",
    label: t("Current status"),
    href: `/${prefix}`,
  };
  const history = {
    key: "events",
    label: t("History"),
    href: pageHref(prefix, "/events"),
  };
  const other = page
    ? otherLanguagePage(languages, page.defaultLocale)
    : undefined;

  return (
    <BoardTop>
      <BoardBrand href={status.href} tag={t("Status")} />
      <BoardNav
        label={t("Status")}
        items={[status, history].map((item) => ({
          ...item,
          active: pathname === item.href,
        }))}
      />
      <BoardControls>
        {page && other ? (
          <BoardLanguageLink
            // the history has a twin in the other language, an event has none
            href={
              pathname === history.href
                ? otherLanguageHistory(other.url, tab)
                : other.url
            }
            locale={other.locale}
            // the language alone, without the region the list of locales adds
            name={localeTranslations[other.locale].name.split(" (")[0]}
          />
        ) : null}
        <BoardThemeMenu />
      </BoardControls>
    </BoardTop>
  );
}
