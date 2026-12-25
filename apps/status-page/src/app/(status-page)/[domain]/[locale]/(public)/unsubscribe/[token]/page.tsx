"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useExtracted } from "next-intl";
import { useParams } from "next/navigation";

import { useHomeHref } from "@/app/(status-page)/[domain]/[locale]/(public)/events/_components/use-home-href";
import {
  BoardButton,
  BoardLinkButton,
} from "@/components/content/board/button";
import { Callout } from "@/components/content/board/callout";
import { SoloLoadError } from "@/components/content/board/load-error";
import { Solo, SoloLoading } from "@/components/content/board/solo";
import { takesEmailSignups } from "@/components/status-page/status-updates";
import {
  useUnsubscribedNotice,
  useUnsubscribeQuestion,
} from "@/components/status-page/use-unsubscribe-question";
import { isDeadLink } from "@/lib/refusal";
import { useTRPC } from "@/lib/trpc/client";

export default function UnsubscribePage() {
  const t = useExtracted();
  const trpc = useTRPC();
  const { token, domain } = useParams<{ token: string; domain: string }>();
  const home = useHomeHref();
  const { data: page } = useQuery(
    trpc.statusPage.get.queryOptions({ slug: domain }),
  );
  const subscriberQuery = useQuery(
    trpc.statusPage.getSubscriberByToken.queryOptions({ token, domain }),
  );
  const unsubscribe = useMutation(
    trpc.statusPage.unsubscribe.mutationOptions({}),
  );
  const subscriber = subscriberQuery.data;
  const question = useUnsubscribeQuestion(subscriber?.maskedEmail);
  const endedNotice = useUnsubscribedNotice(
    subscriber?.maskedEmail,
    takesEmailSignups(page),
  );

  const homeLink = (
    <BoardLinkButton href={home} icon="arrow_back" variant="primary">
      {t("See the current status")}
    </BoardLinkButton>
  );

  if (unsubscribe.isSuccess) {
    return (
      <Solo
        takesFocus
        tone="none"
        icon="mail"
        title={t("Subscription ended")}
        text={endedNotice}
      >
        {homeLink}
      </Solo>
    );
  }

  // only the server's own answer says the link is dead
  const gone =
    subscriber === null ||
    isDeadLink(subscriberQuery.error) ||
    isDeadLink(unsubscribe.error);

  const deadLink = (
    <Solo
      takesFocus={unsubscribe.isError}
      tone="warn"
      icon="link_off"
      title={t("This link no longer works")}
      text={t(
        "It was already used or is an old one. If you still get the notices, use the link in the latest e-mail.",
      )}
    >
      {homeLink}
    </Solo>
  );
  if (gone) return deadLink;

  if (!subscriber) {
    return subscriberQuery.isError ? (
      <SoloLoadError onRetry={() => void subscriberQuery.refetch()} />
    ) : (
      <SoloLoading />
    );
  }

  return (
    <Solo
      tone="none"
      icon="mail"
      title={question.title}
      text={question.text}
      notice={
        unsubscribe.isError ? (
          <Callout kind="err">
            {t("It could not be saved. Try again in a moment.")}
          </Callout>
        ) : null
      }
    >
      <BoardButton
        variant="danger"
        onClick={() => unsubscribe.mutate({ token, domain })}
        busy={unsubscribe.isPending}
      >
        {t("Unsubscribe")}
      </BoardButton>
      <BoardLinkButton href={home}>{t("Keep subscription")}</BoardLinkButton>
    </Solo>
  );
}
