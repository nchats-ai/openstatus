"use client";

import type { StatusReportUpdateType } from "@openstatus/ui/components/blocks/status.types";
import { useQuery } from "@tanstack/react-query";
import { useExtracted, useLocale } from "next-intl";
import { notFound, useParams } from "next/navigation";

import {
  BackLink,
  EventActions,
} from "@/app/(status-page)/[domain]/[locale]/(public)/events/_components/event-parts";
import { Fact, Facts } from "@/components/content/board/facts";
import { SoloLoadError } from "@/components/content/board/load-error";
import {
  PillRow,
  ServiceChip,
  StagePill,
  StatePill,
} from "@/components/content/board/pills";
import { BoardFrame } from "@/components/content/board/shell";
import { SoloLoading } from "@/components/content/board/solo";
import { Statement } from "@/components/content/board/statement";
import { UpdatesCard } from "@/components/content/board/timeline";
import { useStatusPage } from "@/components/status-page/floating-button";
import { shortDateAndClock } from "@/lib/event-time";
import { eventDuration, reportLook, reportView } from "@/lib/event-view";
import { formatClock, formatStamp, isSameDay } from "@/lib/formatter";
import type { Tone } from "@/lib/home-summary";
import { useTRPC } from "@/lib/trpc/client";

const DOT: Record<StatusReportUpdateType, Tone> = {
  investigating: "bad",
  identified: "warn",
  monitoring: "info",
  resolved: "ok",
};

export default function ReportPage() {
  const t = useExtracted();
  const locale = useLocale();
  const { timezone } = useStatusPage();
  const trpc = useTRPC();
  const { id, domain } = useParams<{ id: string; domain: string }>();
  const {
    data: report,
    isError,
    refetch,
  } = useQuery(
    trpc.statusPage.getReport.queryOptions({ id: Number(id), slug: domain }),
  );

  // null is the server's "no such report"; a failed read leaves nothing
  if (report === null) notFound();
  if (!report) {
    return isError ? (
      <SoloLoadError onRetry={() => void refetch()} />
    ) : (
      <SoloLoading />
    );
  }

  const view = reportView(report);
  const stamp = (date: Date) => formatStamp(date, locale, timezone);
  // the facts carry the date: an update of that day needs the time alone
  const updateTime = (date: Date) =>
    isSameDay(date, view.startedAt, timezone)
      ? formatClock(date, locale, timezone)
      : shortDateAndClock(date, locale, timezone);

  const facts = [{ label: t("Started"), value: stamp(view.startedAt) }];
  if (view.resolvedAt) {
    facts.push(
      { label: t("Resolved"), value: stamp(view.resolvedAt) },
      {
        label: t("Duration"),
        value: eventDuration(view.startedAt, view.resolvedAt),
      },
    );
  } else {
    facts.push({ label: t("Latest update"), value: stamp(view.latestAt) });
  }

  return (
    <BoardFrame
      statement={
        <Statement
          long
          {...reportLook(view)}
          eyebrow={t("Incident")}
          title={report.title}
          back={<BackLink />}
          actions={<EventActions />}
        >
          <PillRow>
            <StagePill stage={view.stage} />
          </PillRow>
          <Facts>
            {facts.map((fact) => (
              <Fact key={fact.label} label={fact.label}>
                {fact.value}
              </Fact>
            ))}
            {view.affected.length > 0 ? (
              <Fact label={t("Affected services")}>
                <PillRow>
                  {view.affected.map((service) =>
                    service.impact ? (
                      <StatePill
                        key={service.id}
                        name={service.name}
                        state={service.impact}
                      />
                    ) : (
                      <ServiceChip key={service.id}>{service.name}</ServiceChip>
                    ),
                  )}
                </PillRow>
              </Fact>
            ) : null}
          </Facts>
        </Statement>
      }
    >
      <UpdatesCard
        title={t("Updates")}
        order={t("Newest first")}
        updates={view.updates.map((update) => ({
          id: update.id,
          date: update.date,
          time: updateTime(update.date),
          dot: DOT[update.status],
          pill: <StagePill stage={update.status} />,
          message: update.message,
          impacts:
            update.impactChanges.length > 0 ? (
              <PillRow>
                {update.impactChanges.map((change) => (
                  <StatePill
                    key={change.name}
                    name={change.name}
                    state={change.impact}
                  />
                ))}
              </PillRow>
            ) : null,
        }))}
      />
    </BoardFrame>
  );
}
