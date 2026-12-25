"use client";

import { useQuery } from "@tanstack/react-query";
import { useExtracted } from "next-intl";
import { useParams } from "next/navigation";

import { Link } from "@/components/common/link";
import { BoardButton } from "@/components/content/board/button";
import { BoardCopyLink } from "@/components/content/board/copy-button";
import { BoardIcon } from "@/components/content/board/icons";
import {
  StatusUpdates,
  updatesTabs,
} from "@/components/status-page/status-updates";
import { useTRPC } from "@/lib/trpc/client";

import { useHomeHref } from "./use-home-href";

export function BackLink() {
  const t = useExtracted();
  const home = useHomeHref();
  return (
    <Link variant="unstyled" href={home}>
      <BoardIcon name="arrow_back" size="sm" />
      {t("Current status")}
    </Link>
  );
}

export function EventActions() {
  const t = useExtracted();
  const trpc = useTRPC();
  const { domain } = useParams<{ domain: string }>();
  const { data: page } = useQuery(
    trpc.statusPage.get.queryOptions({ slug: domain }),
  );

  return (
    <>
      <BoardCopyLink />
      {updatesTabs(page).includes("email") ? (
        <StatusUpdates
          page={page}
          defaultTab="email"
          trigger={
            <BoardButton icon="notifications">{t("Get updates")}</BoardButton>
          }
        />
      ) : null}
    </>
  );
}
