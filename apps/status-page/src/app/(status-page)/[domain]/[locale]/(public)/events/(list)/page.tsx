"use client";

import { useQuery } from "@tanstack/react-query";
import { useExtracted, useLocale } from "next-intl";
import { useParams } from "next/navigation";
import { useQueryStates } from "nuqs";

import { Card, EmptyLine } from "@/components/content/board/card";
import { BoardTabs } from "@/components/content/board/dialog";
import {
  HistoryMonth,
  HistoryPanel,
  HistoryTabs,
} from "@/components/content/board/history";
import type { BoardIconName } from "@/components/content/board/icons";
import { MaintenancePill, StagePill } from "@/components/content/board/pills";
import { BoardFrame } from "@/components/content/board/shell";
import { Statement } from "@/components/content/board/statement";
import { useStatusPage } from "@/components/status-page/floating-button";
import { usePathnamePrefix } from "@/hooks/use-pathname-prefix";
import {
  shortDate,
  shortDateAndClock,
  withHourArticles,
} from "@/lib/event-time";
import {
  eventDuration,
  groupByMonth,
  maintenanceView,
  reportView,
} from "@/lib/event-view";
import { formatClock } from "@/lib/formatter";
import { pageHref } from "@/lib/page-address";
import { useTRPC } from "@/lib/trpc/client";

import { searchParamsParsers } from "./search-params";

interface Row {
  id: number;
  href: string;
  date: Date;
  title: string;
  pill: React.ReactNode;
  meta: string;
  services: { id: number; name: string }[];
}

export default function Page() {
  const t = useExtracted();
  const locale = useLocale();
  const { timezone } = useStatusPage();
  const prefix = usePathnamePrefix();
  const [{ tab }, setSearchParams] = useQueryStates(searchParamsParsers);
  const { domain } = useParams<{ domain: string }>();
  const trpc = useTRPC();
  const { data: page } = useQuery(
    trpc.statusPage.get.queryOptions({ slug: domain }),
  );

  if (!page) return null;

  const events = pageHref(prefix, "/events");
  const day = (date: Date) => shortDate(date, locale, timezone);
  const clock = (date: Date) => formatClock(date, locale, timezone);
  const stamp = (date: Date) => shortDateAndClock(date, locale, timezone);

  const reports: Row[] = page.statusReports.map((report) => {
    const view = reportView(report);
    const date = day(view.startedAt);
    return {
      id: report.id,
      href: `${events}/report/${report.id}`,
      date: view.startedAt,
      title: report.title,
      pill: <StagePill stage={view.stage} />,
      meta: view.resolvedAt
        ? `${date} · ${t("lasted {duration}", {
            duration: eventDuration(view.startedAt, view.resolvedAt),
          })}`
        : date,
      services: view.affected,
    };
  });

  const maintenances: Row[] = page.maintenances.map((maintenance) => {
    const { from, to } = maintenance;
    return {
      id: maintenance.id,
      href: `${events}/maintenance/${maintenance.id}`,
      date: from,
      title: maintenance.title,
      pill: <MaintenancePill status={maintenanceView(maintenance).status} />,
      meta:
        day(from) === day(to)
          ? withHourArticles(
              t("{date}, {from} to {to}", {
                date: day(from),
                from: clock(from),
                to: clock(to),
              }),
              locale,
            )
          : `${stamp(from)} – ${stamp(to)}`,
      services: maintenance.maintenancesToPageComponents.map(
        (affected) => affected.pageComponent,
      ),
    };
  });

  const months = (rows: Row[], icon: BoardIconName, empty: string) =>
    rows.length === 0 ? (
      <Card roomy>
        <EmptyLine icon={icon}>{empty}</EmptyLine>
      </Card>
    ) : (
      groupByMonth(rows, (row) => row.date, {
        locale,
        timeZone: timezone,
      }).map((month) => (
        <HistoryMonth key={month.key} label={month.label} rows={month.events} />
      ))
    );

  return (
    <HistoryTabs
      value={tab}
      onValueChange={(value) =>
        setSearchParams({
          tab: searchParamsParsers.tab.parse(value),
        })
      }
    >
      <BoardFrame
        statement={
          <Statement
            long
            tone="none"
            icon="history"
            eyebrow={t("Status")}
            title={t("History")}
            lead={t("Every incident and maintenance published on this page.")}
          >
            <BoardTabs
              label={t("History")}
              tabs={[
                { value: "reports", label: t("Incidents") },
                { value: "maintenances", label: t("Maintenances") },
              ]}
            />
          </Statement>
        }
      >
        <HistoryPanel value="reports" empty={reports.length === 0}>
          {months(
            reports,
            "task_alt",
            t(
              "No incident published so far. When there is one, it stays on record here.",
            ),
          )}
        </HistoryPanel>
        <HistoryPanel value="maintenances" empty={maintenances.length === 0}>
          {months(
            maintenances,
            "event_available",
            t("No maintenance published so far."),
          )}
        </HistoryPanel>
      </BoardFrame>
    </HistoryTabs>
  );
}
