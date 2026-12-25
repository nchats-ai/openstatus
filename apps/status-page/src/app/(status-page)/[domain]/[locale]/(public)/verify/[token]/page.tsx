"use client";

import type { RouterOutputs } from "@openstatus/api";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useExtracted } from "next-intl";
import { useParams } from "next/navigation";
import { useState } from "react";

import { useHomeHref } from "@/app/(status-page)/[domain]/[locale]/(public)/events/_components/use-home-href";
import {
  BoardButton,
  BoardLinkButton,
} from "@/components/content/board/button";
import { Solo } from "@/components/content/board/solo";
import {
  StatusUpdates,
  takesEmailSignups,
} from "@/components/status-page/status-updates";
import { usePathnamePrefix } from "@/hooks/use-pathname-prefix";
import { pageHref } from "@/lib/page-address";
import { isDeadLink, refusalOf } from "@/lib/refusal";
import { useTRPC } from "@/lib/trpc/client";

type Page = NonNullable<RouterOutputs["statusPage"]["get"]>;

/**
 * Where the confirmation e-mail's link leads. Mail scanners open every link, so
 * only the button confirms.
 */
export default function VerifyPage() {
  const t = useExtracted();
  const trpc = useTRPC();
  const { token, domain } = useParams<{ token: string; domain: string }>();
  const prefix = usePathnamePrefix();
  const home = useHomeHref();
  const { data: page } = useQuery(
    trpc.statusPage.get.queryOptions({ slug: domain }),
  );
  const { mutate, data, error, isError, isPending, isSuccess } = useMutation(
    trpc.statusPage.verifyEmail.mutationOptions({}),
  );
  const confirm = () => mutate({ slug: domain, token });
  const [triedAgain, setTriedAgain] = useState(false);

  const homeLink = (primary = true) => (
    <BoardLinkButton
      href={home}
      icon="arrow_back"
      variant={primary ? "primary" : "plain"}
    >
      {t("See the current status")}
    </BoardLinkButton>
  );

  if (isSuccess) {
    return (
      <Solo
        takesFocus
        tone="ok"
        icon="mark_email_read"
        title={t("Subscription confirmed")}
        text={t(
          "This page's notices will be sent to {email}. Every e-mail has a link to manage or end the subscription.",
          { email: data?.email ?? "" },
        )}
      >
        <BoardLinkButton
          variant="primary"
          icon="tune"
          href={pageHref(prefix, `/manage/${token}`)}
        >
          {t("Manage subscription")}
        </BoardLinkButton>
        {homeLink(false)}
      </Solo>
    );
  }

  if (!isError) {
    return (
      <Solo
        takesFocus={triedAgain}
        tone="none"
        icon="mail"
        title={t("Confirm your subscription")}
        text={t(
          "One click left: this page's notices only arrive after you confirm.",
        )}
      >
        <BoardButton
          variant="primary"
          icon={isPending ? "progress_activity" : undefined}
          busy={isPending}
          onClick={confirm}
        >
          {isPending
            ? t("Confirming your subscription…")
            : t("Confirm subscription")}
        </BoardButton>
      </Solo>
    );
  }

  switch (isDeadLink(error) ? "not-found" : refusalOf(error)) {
    case "link-expired":
      return (
        <Solo
          takesFocus
          tone="warn"
          icon="schedule"
          title={t("This link is no longer valid")}
          text={
            takesEmailSignups(page)
              ? t(
                  "The confirmation link is valid for up to 7 days. Subscribe again to get another one.",
                )
              : t("The confirmation link is valid for up to 7 days.")
          }
        >
          <Resubscribe page={page} fallback={homeLink()} />
        </Solo>
      );
    case "not-found":
      return (
        <Solo
          takesFocus
          tone="warn"
          icon="link_off"
          title={t("This link no longer works")}
          text={t(
            "It was already used or is an old one. If you still get the notices, use the link in the latest e-mail.",
          )}
        >
          {homeLink()}
        </Solo>
      );
    default:
      return (
        <Solo
          takesFocus
          tone="none"
          icon="error"
          title={t("It could not be confirmed right now")}
          text={t("Try again in a moment. Your subscription was not lost.")}
        >
          <BoardButton
            variant="primary"
            icon="refresh"
            onClick={() => {
              setTriedAgain(true);
              confirm();
            }}
          >
            {t("Try again")}
          </BoardButton>
          {homeLink(false)}
        </Solo>
      );
  }
}

/** The way back in, while the page still takes e-mail sign-ups. */
function Resubscribe({
  page,
  fallback,
}: {
  page: Page | null | undefined;
  fallback: React.ReactNode;
}) {
  if (!takesEmailSignups(page)) return fallback;
  return <StatusUpdates page={page} defaultTab="email" />;
}
