"use client";

import type { RouterOutputs } from "@openstatus/api";
import { useExtracted, useLocale } from "next-intl";

import { Link } from "@/components/common/link";
import { useStatusPage } from "@/components/status-page/floating-button";
import { usePathnamePrefix } from "@/hooks/use-pathname-prefix";
import { mediumDate, shortDate } from "@/lib/event-time";
import { eventDuration } from "@/lib/event-view";
import { formatStamp } from "@/lib/formatter";
import {
  componentState,
  dayEvents,
  dayKind,
  openReports,
  plannedMaintenances,
  publishingSince,
  recentReports,
  runningMaintenances,
  serviceNames,
  showsDaysBefore,
  WEEK_MS,
} from "@/lib/home-board";
import { homeSummary, sinceDate } from "@/lib/home-summary";
import { pageHref } from "@/lib/page-address";
import { openReportImpacts } from "@/lib/report-impacts";

import { Card, CardHeader, CardTitle, EmptyLine } from "./card";
import { componentIcon } from "./component-icon";
import { DayStrip, Legend } from "./day-strip";
import { EventBlock, EventMeta } from "./event-block";
import { Notices } from "./home-notices";
import { Maintenance, OpenIncident } from "./home-statement";
import { BoardIcon } from "./icons";
import { CalendarTitle } from "./load-error";
import { ServiceChip, StagePill, StatePill } from "./pills";
import { BoardFrame } from "./shell";
import { Statement, StatementNow } from "./statement";
import { useHomeSummaryWords } from "./use-home-summary-words";

type Page = NonNullable<RouterOutputs["statusPage"]["get"]>;
type Uptime = NonNullable<RouterOutputs["statusPage"]["getUptime"]>;

/** The page's services, in the order the page gives them. */
function pageServices(page: Page) {
  return page.trackers.flatMap((tracker) =>
    tracker.type === "component" ? [tracker.component] : tracker.components,
  );
}

export function HomeLoading() {
  const t = useExtracted();
  const { numberOfDays } = useStatusPage();
  return (
    <BoardFrame
      statement={
        <Statement
          tone="none"
          icon="progress_activity"
          spin
          eyebrow={t("Status now")}
          title={t("Loading the status of the services…")}
        />
      }
    >
      <Card roomy>
        <CardHeader>
          <CalendarTitle days={numberOfDays} />
        </CardHeader>
        <div className="b-cstate load">
          <BoardIcon name="progress_activity" spin />
          <span>{t("Loading…")}</span>
        </div>
      </Card>
    </BoardFrame>
  );
}

export function Home({ page, uptime }: { page: Page; uptime: Uptime }) {
  const t = useExtracted();
  const locale = useLocale();
  const prefix = usePathnamePrefix();
  const words = useHomeSummaryWords();
  const { timezone: timeZone, numberOfDays } = useStatusPage();

  const now = page.readAt;
  const times = {
    now,
    timeZone,
    eventsHref: pageHref(prefix, "/events"),
  };
  const components = pageServices(page);
  const order = components.map((component) => component.id);
  const impacts = openReportImpacts(page);
  const since = publishingSince(components);
  const sinceText = since ? sinceDate(since, locale, timeZone) : undefined;

  const services = components.map((component) => {
    const row = uptime.find((u) => u.pageComponentId === component.id);
    // the days are keyed by UTC midnight, whatever zone grouped them
    const days = (row?.data ?? []).map((day) => {
      const kind = dayKind(day.bar);
      return {
        day: day.day,
        kind,
        date: mediumDate(new Date(day.day), locale, "UTC"),
        events: dayEvents(kind, day.events, page.statusReports, now).map(
          ({ title, from, ended }) => ({
            title,
            meta: ended
              ? t("lasted {duration}", {
                  duration: eventDuration(from, ended),
                })
              : undefined,
          }),
        ),
      };
    });
    return {
      id: component.id,
      name: component.name,
      state: componentState(component.status, impacts.get(component.id)),
      days,
      since: component.createdAt
        ? sinceDate(component.createdAt, locale, timeZone)
        : undefined,
      first: row?.data[0]?.day,
    };
  });

  const allDays = services.flatMap((service) => service.days);
  const kinds = allDays.map((d) => d.kind);
  const blank = kinds.includes("empty");
  const missing =
    since !== undefined && showsDaysBefore(since, allDays, timeZone);
  // nothing before today on any service
  const fresh =
    blank &&
    services.every((service) =>
      service.days.slice(0, -1).every((day) => day.kind === "empty"),
    );
  const first = services.find((service) => service.first)?.first;
  const axis = first ? (
    <>
      <span>{shortDate(new Date(first), locale, "UTC")}</span>
      <span>{t("today")}</span>
    </>
  ) : null;

  const open = openReports(page, order);
  const running = runningMaintenances(page, now);
  const planned = plannedMaintenances(page, now);
  const recent = recentReports(page, order, now);
  const summary = homeSummary(
    {
      components: services,
      openIncidents: page.openEvents.filter((e) => e.type !== "maintenance")
        .length,
      maintenances: page.maintenances.map(
        ({ from, to, maintenancesToPageComponents }) => ({
          from,
          to,
          services: serviceNames(maintenancesToPageComponents, order),
        }),
      ),
      since: missing ? since : undefined,
      now,
      timeZone,
      locale,
    },
    words,
  );
  // the page has published for less than the week the card covers
  const young = since && missing && now.getTime() - since.getTime() < WEEK_MS;

  return (
    <BoardFrame
      statement={
        <Statement
          tone={summary.tone}
          icon={summary.icon}
          eyebrow={t("Status now")}
          title={summary.title}
          lead={summary.text}
          when={t("Updated on {date}", {
            date: formatStamp(now, locale, timeZone),
          })}
          actions={<Notices page={page} prefix={prefix} />}
        >
          {open.map((report) => (
            <OpenIncident key={report.id} report={report} {...times} />
          ))}
          {running.map((maintenance) => (
            <StatementNow key={maintenance.id} tone="info">
              <Maintenance
                as="h2"
                maintenance={maintenance}
                order={order}
                {...times}
              />
            </StatementNow>
          ))}
        </Statement>
      }
    >
      <Card roomy>
        <CardHeader>
          <CalendarTitle days={numberOfDays} />
          <Legend
            kinds={
              fresh
                ? [
                    "clear",
                    ...(["degraded", "outage", "maintenance"] as const).filter(
                      (kind) => kinds.includes(kind),
                    ),
                    "empty",
                  ]
                : [
                    "clear",
                    "degraded",
                    "outage",
                    "maintenance",
                    ...(blank ? (["empty"] as const) : []),
                  ]
            }
          />
        </CardHeader>
        <div className="b-row ax">
          <span />
          <div className="sp-axis">{axis}</div>
        </div>
        {services.map((service) => (
          <div key={service.id} className="b-row">
            <div className="nm">
              <BoardIcon name={componentIcon(service.name)} size="sm" />
              <b>{service.name}</b>
              <StatePill state={service.state} />
            </div>
            <DayStrip
              name={service.name}
              days={service.days}
              since={service.since}
            />
          </div>
        ))}
        <div className="sp-axis b-ax-foot">{axis}</div>
        <p className="b-matrix-note">
          {missing && sinceText
            ? t(
                "This page has published incidents since {date}. Earlier days show no data.",
                { date: sinceText },
              )
            : t(
                "Each mark is one day. It shows whether an incident or a maintenance was published for that day.",
              )}
        </p>
      </Card>
      <div className="b-two">
        <Card>
          <CardTitle icon="construction">{t("Planned maintenance")}</CardTitle>
          {planned.length === 0 ? (
            <EmptyLine icon="event_available">
              {t("No planned maintenance.")}
            </EmptyLine>
          ) : (
            planned.map((maintenance) => (
              <Maintenance
                key={maintenance.id}
                as="h3"
                maintenance={maintenance}
                order={order}
                {...times}
              />
            ))
          )}
        </Card>
        <Card>
          <CardTitle icon="history">{t("Last 7 days")}</CardTitle>
          {recent.length === 0 ? (
            <EmptyLine icon="task_alt">
              {young && sinceText
                ? t("No published incident since {date}.", { date: sinceText })
                : t("No published incident in the last 7 days.")}
            </EmptyLine>
          ) : (
            recent.map((report) => (
              <EventBlock
                key={report.id}
                title={report.title}
                pills={
                  <>
                    <StagePill stage="resolved" />
                    {report.services.map((name) => (
                      <ServiceChip key={name}>{name}</ServiceChip>
                    ))}
                  </>
                }
              >
                <EventMeta>
                  {`${shortDate(report.started, locale, timeZone)} · ${t(
                    "lasted {duration}",
                    {
                      duration: eventDuration(report.started, report.resolved),
                    },
                  )}`}
                </EventMeta>
              </EventBlock>
            ))
          )}
          {recent.length === 0 && young ? null : (
            <div className="b-more">
              <Link
                variant="unstyled"
                className="sp-link"
                href={times.eventsHref}
              >
                {t("See the full history")}
                <BoardIcon name="arrow_forward" size="xs" />
              </Link>
            </div>
          )}
        </Card>
      </div>
    </BoardFrame>
  );
}
