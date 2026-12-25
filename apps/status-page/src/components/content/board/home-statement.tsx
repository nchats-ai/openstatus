"use client";

import { useExtracted, useLocale } from "next-intl";

import { ProcessMessage } from "@/components/content/process-message";
import {
  mediumDate,
  shortDateAndClock,
  shortZone,
  weekdayDate,
  withHourArticles,
} from "@/lib/event-time";
import { formatClock, isSameDay } from "@/lib/formatter";
import {
  type openReports,
  reportTone,
  type runningMaintenances,
  serviceNames,
} from "@/lib/home-board";

import { EventBlock, EventMeta, EventUpdate } from "./event-block";
import { MaintenancePill, ServiceChip, StagePill, StatePill } from "./pills";
import { StatementNow } from "./statement";

export interface Times {
  now: Date;
  timeZone: string;
  /** The path of this page's events. */
  eventsHref: string;
}

/** An open incident, under the statement. */
export function OpenIncident({
  report,
  now,
  timeZone,
  eventsHref,
}: Times & { report: ReturnType<typeof openReports>[number] }) {
  const t = useExtracted();
  const locale = useLocale();
  const time = (date: Date) =>
    isSameDay(date, now, timeZone)
      ? formatClock(date, locale, timeZone)
      : shortDateAndClock(date, locale, timeZone);

  return (
    <StatementNow tone={reportTone(report)}>
      <EventBlock
        as="h2"
        title={report.title}
        pills={
          <>
            <StagePill stage={report.stage} />
            {report.impacts.map((impact) => (
              <StatePill
                key={impact.id}
                name={impact.name}
                state={impact.impact}
              />
            ))}
            {report.unrated.map((name) => (
              <ServiceChip key={name}>{name}</ServiceChip>
            ))}
          </>
        }
        link={{
          href: `${eventsHref}/report/${report.id}`,
          label: t("See the incident"),
        }}
      >
        <EventUpdate label={`${t("Latest update")} · ${time(report.updated)}`}>
          <ProcessMessage value={report.message} />
        </EventUpdate>
        <EventMeta>
          {withHourArticles(
            isSameDay(report.started, now, timeZone)
              ? t("Started today at {time}", {
                  time: formatClock(report.started, locale, timeZone),
                })
              : t("Started on {date} at {time}", {
                  date: mediumDate(report.started, locale, timeZone),
                  time: formatClock(report.started, locale, timeZone),
                }),
            locale,
          )}
        </EventMeta>
      </EventBlock>
    </StatementNow>
  );
}

function useSpan({ timeZone }: Times) {
  const t = useExtracted();
  const locale = useLocale();
  return (from: Date, to: Date) => {
    const zone = shortZone(from, locale, timeZone);
    if (isSameDay(from, to, timeZone)) {
      return withHourArticles(
        t("{day}, {start} to {end} ({zone})", {
          day: weekdayDate(from, locale, timeZone),
          start: formatClock(from, locale, timeZone),
          end: formatClock(to, locale, timeZone),
          zone,
        }),
        locale,
      );
    }
    return t("{start} to {end} ({zone})", {
      start: shortDateAndClock(from, locale, timeZone),
      end: shortDateAndClock(to, locale, timeZone),
      zone,
    });
  };
}

/** A maintenance, running or ahead. */
export function Maintenance({
  maintenance,
  order,
  as,
  ...times
}: Times & {
  maintenance: ReturnType<typeof runningMaintenances>[number];
  order: number[];
  as: "h2" | "h3";
}) {
  const t = useExtracted();
  const span = useSpan(times);
  const running = maintenance.from <= times.now;

  return (
    <EventBlock
      as={as}
      title={maintenance.title}
      pills={
        <>
          <MaintenancePill status={running ? "in_progress" : "scheduled"} />
          {serviceNames(maintenance.maintenancesToPageComponents, order).map(
            (name) => (
              <ServiceChip key={name}>{name}</ServiceChip>
            ),
          )}
        </>
      }
      link={{
        href: `${times.eventsHref}/maintenance/${maintenance.id}`,
        label: t("See the maintenance"),
      }}
    >
      <EventMeta icon="schedule">
        {span(maintenance.from, maintenance.to)}
      </EventMeta>
      <ProcessMessage value={maintenance.message} />
    </EventBlock>
  );
}
