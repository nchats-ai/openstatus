"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useExtracted, useLocale } from "next-intl";
import { useParams } from "next/navigation";

import { useHomeHref } from "@/app/(status-page)/[domain]/[locale]/(public)/events/_components/use-home-href";
import {
  BoardButton,
  BoardLinkButton,
} from "@/components/content/board/button";
import { Callout } from "@/components/content/board/callout";
import { Card, CardTitle } from "@/components/content/board/card";
import { BoardConfirm } from "@/components/content/board/dialog";
import { Fact, Facts } from "@/components/content/board/facts";
import { FormColumn } from "@/components/content/board/form-parts";
import { SoloLoadError } from "@/components/content/board/load-error";
import { BoardFrame } from "@/components/content/board/shell";
import { Solo, SoloLoading } from "@/components/content/board/solo";
import { Statement } from "@/components/content/board/statement";
import { FormManageSubscription } from "@/components/forms/form-manage-subscription";
import { useStatusPage } from "@/components/status-page/floating-button";
import { useUnsubscribeQuestion } from "@/components/status-page/use-unsubscribe-question";
import { formatDate } from "@/lib/formatter";
import { isDeadLink } from "@/lib/refusal";
import { useTRPC } from "@/lib/trpc/client";

export default function ManagePage() {
  const t = useExtracted();
  const locale = useLocale();
  const { timezone } = useStatusPage();
  const trpc = useTRPC();
  const { token, domain } = useParams<{ token: string; domain: string }>();
  const home = useHomeHref();
  const { data: page } = useQuery(
    trpc.statusPage.get.queryOptions({ slug: domain }),
  );
  const {
    data: subscription,
    error,
    isError,
    refetch,
  } = useQuery(
    trpc.statusPage.getSubscriptionByToken.queryOptions({
      slug: domain,
      token,
    }),
  );
  // a refused save may mean the subscription ended meanwhile
  const update = useMutation(
    trpc.statusPage.updateSubscription.mutationOptions({
      onError: () => void refetch(),
    }),
  );
  const unsubscribe = useMutation(
    trpc.statusPage.unsubscribe.mutationOptions({
      onSuccess: () => refetch(),
    }),
  );

  const question = useUnsubscribeQuestion(subscription?.email);

  if (!subscription) {
    // only the server's own answer says the link is dead
    const gone = subscription === null || isDeadLink(error);
    if (!gone) {
      return isError ? (
        <SoloLoadError onRetry={() => void refetch()} />
      ) : (
        <SoloLoading />
      );
    }
    return (
      <Solo
        tone="warn"
        icon="link_off"
        title={t("This link no longer works")}
        text={t(
          "It was already used or is an old one. If you still get the notices, use the link in the latest e-mail.",
        )}
      >
        <BoardLinkButton href={home} icon="arrow_back" variant="primary">
          {t("See the current status")}
        </BoardLinkButton>
      </Solo>
    );
  }

  const ended = !!subscription.unsubscribedAt;
  const date = (value: Date) =>
    formatDate(value, { locale, timeZone: timezone, month: "short" });
  const email = subscription.email;

  return (
    <BoardFrame
      statement={
        <Statement
          long
          tone="none"
          icon="mail"
          eyebrow={t("E-mail subscription")}
          title={t("Manage subscription")}
        >
          <Facts>
            {email ? <Fact label={t("E-mail")}>{email}</Fact> : null}
            {subscription.acceptedAt ? (
              <Fact label={t("Confirmed on")}>
                {date(subscription.acceptedAt)}
              </Fact>
            ) : null}
            {subscription.unsubscribedAt ? (
              <Fact label={t("Ended on")}>
                {date(subscription.unsubscribedAt)}
              </Fact>
            ) : null}
          </Facts>
        </Statement>
      }
    >
      <Card roomy>
        <FormColumn>
          <CardTitle icon="notifications">
            {t("Which notices to get")}
          </CardTitle>
          {unsubscribe.isError ? (
            <Callout kind="err">
              {t("It could not be saved. Try again in a moment.")}
            </Callout>
          ) : null}
          <FormManageSubscription
            page={page}
            ended={ended}
            endedHere={unsubscribe.isPending || unsubscribe.isSuccess}
            defaultValues={{
              pageComponents: subscription.componentIds,
              subscribeComponents: subscription.componentIds.length > 0,
            }}
            onSubmit={async (values) => {
              await update.mutateAsync({ slug: domain, token, ...values });
            }}
            cancel={
              <BoardConfirm
                trigger={
                  <BoardButton
                    variant="danger"
                    disabled={ended}
                    busy={unsubscribe.isPending}
                  >
                    {t("Unsubscribe")}
                  </BoardButton>
                }
                title={question.title}
                text={question.text}
                cancelLabel={t("Keep subscription")}
                actionLabel={t("Unsubscribe")}
                onConfirm={() => unsubscribe.mutate({ token, domain })}
              />
            }
          />
        </FormColumn>
      </Card>
    </BoardFrame>
  );
}
