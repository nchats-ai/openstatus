"use client";

import type { RouterOutputs } from "@openstatus/api";
import { useExtracted } from "next-intl";
import { Fragment } from "react";

import { StatusUpdates } from "@/components/status-page/status-updates";
import { pageHref } from "@/lib/page-address";

import { BoardTextButton } from "./button";
import { BoardIcon } from "./icons";

type Page = NonNullable<RouterOutputs["statusPage"]["get"]>;

/**
 * How to get the notices: the sign-up button with the feeds beside it, or the
 * feeds alone while the page takes no e-mail subscriptions.
 */
export function Notices({ page, prefix }: { page: Page; prefix: string }) {
  const t = useExtracted();
  const types = page.statusUpdateTypes;
  const email = types.includes("email");
  const feed = (type: "rss" | "atom" | "json") =>
    pageHref(prefix, `/feed/${type}`);

  const feeds = [
    ...(types.includes("rss")
      ? [
          <a key="rss" href={feed("rss")}>
            RSS
          </a>,
          <a key="atom" href={feed("atom")}>
            Atom
          </a>,
        ]
      : []),
    ...(types.includes("json")
      ? [
          <a key="json" href={feed("json")}>
            JSON
          </a>,
        ]
      : []),
    ...(types.includes("slack-feed")
      ? [
          <StatusUpdates
            key="slack"
            page={page}
            defaultTab="slack"
            trigger={<BoardTextButton>Slack</BoardTextButton>}
          />,
        ]
      : []),
  ];
  const list = feeds.map((link, index) => (
    <Fragment key={link.key}>
      {index > 0 ? " · " : null}
      {link}
    </Fragment>
  ));

  if (email) {
    return (
      <>
        <StatusUpdates page={page} defaultTab="email" />
        {feeds.length > 0 ? (
          <span className="b-alt">
            {t("or by")} {list}
          </span>
        ) : null}
      </>
    );
  }

  if (feeds.length === 0) return null;
  return (
    <span className="b-alt solo">
      <BoardIcon name="notifications" size="sm" />
      <span>
        {t("Get the notices by")} {list}
      </span>
    </span>
  );
}
