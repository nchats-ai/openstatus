"use client";

import type { StatusMaintenanceStatus } from "@openstatus/ui/components/blocks/status.types";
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
  MaintenancePill,
  PillRow,
  ServiceChip,
  StatePill,
} from "@/components/content/board/pills";
import { BoardFrame } from "@/components/content/board/shell";
import { SoloLoading } from "@/components/content/board/solo";
import { Statement } from "@/components/content/board/statement";
import { EventText, UpdatesCard } from "@/components/content/board/timeline";
import { useStatusPage } from "@/components/status-page/floating-button";
import { capitalize, shortDateAndClock, weekday } from "@/lib/event-time";
import { maintenanceView } from "@/lib/event-view";
import { formatStamp } from "@/lib/formatter";
import type { Tone } from "@/lib/home-summary";
import { useTRPC } from "@/lib/trpc/client";

const DOT: Record<StatusMaintenanceStatus, Tone> = {
  scheduled: "info",
  in_progress: "info",
  completed: "ok",
};

export default function MaintenancePage() {
  const t = useExtracted();
  const locale = useLocale();
  const { timezone } = useStatusPage();
  const trpc = useTRPC();
  const { id, domain } = useParams<{ id: string; domain: string }>();
  const {
    data: maintenance,
    isError,
    refetch,
  } = useQuery(
    trpc.statusPage.getMaintenance.queryOptions({
      id: Number(id),
      slug: domain,
    }),
  );

  // null is the server's "no such maintenance"; a failed read leaves nothing
  if (maintenance === null) notFound();
  if (!maintenance) {
    return isError ? (
      <SoloLoadError onRetry={() => void refetch()} />
    ) : (
      <SoloLoading />
    );
  }

  const view = maintenanceView(maintenance);
  const stamp = (date: Date) =>
    `${capitalize(weekday(date, locale, timezone), locale)}, ${formatStamp(date, locale, timezone)}`;

  return (
    <BoardFrame
      statement={
        <Statement
          long
          tone="info"
          icon="construction"
          eyebrow={t("Maintenance")}
          title={maintenance.title}
          back={<BackLink />}
          actions={<EventActions />}
        >
          {view.lead ? <EventText lead>{view.lead}</EventText> : null}
          <PillRow>
            <MaintenancePill status={view.status} />
          </PillRow>
          <Facts>
            <Fact label={t("Start")}>{stamp(maintenance.from)}</Fact>
            <Fact label={t("Planned end")}>{stamp(maintenance.to)}</Fact>
            {maintenance.maintenancesToPageComponents.length > 0 ? (
              <Fact label={t("Affected services")}>
                <PillRow>
                  {maintenance.maintenancesToPageComponents.map(
                    ({ pageComponent }) =>
                      view.status === "in_progress" ? (
                        <StatePill
                          key={pageComponent.id}
                          name={pageComponent.name}
                          state="maintenance"
                        />
                      ) : (
                        <ServiceChip key={pageComponent.id}>
                          {pageComponent.name}
                        </ServiceChip>
                      ),
                  )}
                </PillRow>
              </Fact>
            ) : null}
          </Facts>
        </Statement>
      }
    >
      {view.updates.length > 0 ? (
        <UpdatesCard
          title={t("Updates")}
          order={t("Newest first")}
          updates={view.updates.map((update) => ({
            id: update.id,
            date: update.date,
            time: shortDateAndClock(update.date, locale, timezone),
            dot: DOT[update.status],
            pill: <MaintenancePill status={update.status} />,
            message: update.message,
          }))}
        />
      ) : null}
    </BoardFrame>
  );
}
