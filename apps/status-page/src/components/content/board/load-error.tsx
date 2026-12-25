"use client";

import { useExtracted } from "next-intl";

import { BoardButton } from "./button";
import { Card, CardHeader, CardTitle } from "./card";
import { BoardIcon } from "./icons";
import { BoardFrame } from "./shell";
import { Solo } from "./solo";
import { Statement } from "./statement";

export function CalendarTitle({ days }: { days: number }) {
  const t = useExtracted();
  return (
    <CardTitle icon="calendar_month">
      {t("Services over the last {days} days", { days: String(days) })}
    </CardTitle>
  );
}

function useFailedReadTitle() {
  const t = useExtracted();
  return t("The status could not be loaded right now");
}

/** The title, sentence and button of every read that failed. */
function useFailedRead(onRetry: () => void) {
  const t = useExtracted();
  return {
    title: useFailedReadTitle(),
    lead: t(
      "This page could not fetch the information. Try again in a moment.",
    ),
    retry: (
      <BoardButton variant="primary" icon="refresh" onClick={onRetry}>
        {t("Try again")}
      </BoardButton>
    ),
  };
}

/** What the home shows. */
export function LoadError({
  onRetry,
  days,
}: {
  onRetry: () => void;
  /** How many days the page covers. */
  days: number;
}) {
  const t = useExtracted();
  const { title, lead, retry } = useFailedRead(onRetry);
  return (
    <BoardFrame
      statement={
        <Statement
          tone="none"
          icon="error"
          eyebrow={t("Status now")}
          title={title}
          lead={lead}
          actions={retry}
        />
      }
    >
      <Card roomy>
        <CardHeader>
          <CalendarTitle days={days} />
        </CardHeader>
        <div className="b-cstate">
          <BoardIcon name="error" />
          <p>{t("The services show here once the page loads again.")}</p>
        </div>
      </Card>
    </BoardFrame>
  );
}

/** The same on any other page: the message alone, without the home's texts. */
export function SoloLoadError({ onRetry }: { onRetry: () => void }) {
  const { title, lead, retry } = useFailedRead(onRetry);
  return (
    <Solo tone="none" icon="error" title={title} text={lead}>
      {retry}
    </Solo>
  );
}

/** The same with the tab's title, where no page is left to give one. */
export function AddressLoadError({ onRetry }: { onRetry: () => void }) {
  const title = useFailedReadTitle();
  return (
    <>
      <title>{title}</title>
      <SoloLoadError onRetry={onRetry} />
    </>
  );
}
