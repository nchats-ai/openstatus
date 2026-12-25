/**
 * What the event pages and the history say of a report or a maintenance, out of
 * its updates. Pure: the words and the drawing stay with the components.
 */
import { TZDate } from "@date-fns/tz";
import type { RouterOutputs } from "@openstatus/api";
import {
  currentImpactsFromUpdates,
  worstImpact,
} from "@openstatus/db/src/schema/page_components/constants";
import { getMaintenanceStatus } from "@openstatus/ui/components/blocks/status.utils";

import { capitalize } from "./event-time";
import type { ComponentState, Tone } from "./home-summary";
import { updatesWithImpactChanges } from "./report-impacts";

type Report = NonNullable<RouterOutputs["statusPage"]["getReport"]>;
type Maintenance = NonNullable<RouterOutputs["statusPage"]["getMaintenance"]>;

const MINUTE_MS = 60_000;
const HOUR_MINUTES = 60;
const DAY_MINUTES = 24 * HOUR_MINUTES;

function newestFirst<T extends { id: number; date: Date }>(updates: T[]) {
  return [...updates].sort(
    (a, b) => b.date.getTime() - a.date.getTime() || b.id - a.id,
  );
}

/**
 * When a report was resolved: the first of the resolved updates it ends with,
 * so that a later note does not make it last longer. Undefined while open.
 */
export function resolvedAt(
  updates: { id: number; date: Date; status: string }[],
) {
  const newest = newestFirst(updates);
  const stillOpen = newest.findIndex((u) => u.status !== "resolved");
  return newest.slice(0, stillOpen === -1 ? newest.length : stillOpen).at(-1)
    ?.date;
}

export function reportView(report: Report) {
  const updates = newestFirst(
    updatesWithImpactChanges({
      statusReportsToPageComponents: report.statusReportsToPageComponents,
      statusReportUpdates: report.statusReportUpdates,
    }),
  );
  const latest = updates.at(0);
  const startedAt = updates.at(-1)?.date ?? report.createdAt ?? new Date();
  const resolved =
    report.status === "resolved" || latest?.status === "resolved";

  const current = currentImpactsFromUpdates(
    report.statusReportUpdates.map((u) => ({
      id: u.id,
      date: u.date,
      componentImpacts: u.statusReportUpdateToPageComponents,
    })),
  );
  const affected = report.statusReportsToPageComponents.map(
    ({ pageComponent }) => {
      const impact = current.get(pageComponent.id);
      return {
        id: pageComponent.id,
        name: pageComponent.name,
        // absent for a component no update gave an impact
        impact: impact && resolved ? ("operational" as const) : impact,
      };
    },
  );

  return {
    updates,
    startedAt,
    latestAt: latest?.date ?? startedAt,
    resolved,
    resolvedAt: resolvedAt(report.statusReportUpdates),
    stage: resolved ? ("resolved" as const) : (latest?.status ?? report.status),
    affected,
  };
}

/** How an incident reads at a glance: over, or the worst it does now. */
export function reportLook({
  resolved,
  affected,
}: {
  resolved: boolean;
  affected: { impact?: ComponentState }[];
}): { tone: Tone; icon: "task_alt" | "cancel" | "warning" | "info" } {
  if (resolved) return { tone: "ok", icon: "task_alt" };
  const worst = worstImpact(
    affected.flatMap(({ impact }) =>
      impact && impact !== "maintenance" ? [impact] : [],
    ),
  );
  if (worst === "major_outage") return { tone: "bad", icon: "cancel" };
  const unrated =
    affected.length > 0 && affected.every(({ impact }) => !impact);
  if (worst === "operational" && !unrated) {
    return { tone: "info", icon: "info" };
  }
  return { tone: "warn", icon: "warning" };
}

export function maintenanceView(maintenance: Maintenance) {
  const updates = newestFirst(maintenance.maintenanceUpdates).map((update) => ({
    ...update,
    // a maintenance's updates carry no stage: the window says which it was
    status: getMaintenanceStatus(maintenance, update.date),
  }));
  return {
    status: getMaintenanceStatus(maintenance),
    updates,
    // `message` repeats one of the updates; said once
    lead: updates.some((u) => u.message === maintenance.message)
      ? undefined
      : maintenance.message,
  };
}

/** "38 min", "1 h 10 min", "2 d 3 h": the same in every language. */
export function eventDuration(from: Date, to: Date) {
  const total = Math.max(
    1,
    Math.round((to.getTime() - from.getTime()) / MINUTE_MS),
  );
  const days = Math.floor(total / DAY_MINUTES);
  const hours = Math.floor((total % DAY_MINUTES) / HOUR_MINUTES);
  const minutes = total % HOUR_MINUTES;
  return [
    days > 0 ? `${days} d` : undefined,
    hours > 0 ? `${hours} h` : undefined,
    minutes > 0 ? `${minutes} min` : undefined,
  ]
    .filter(Boolean)
    .join(" ");
}

/** Newest month first and newest event first, by the page's calendar. */
export function groupByMonth<T>(
  events: T[],
  dateOf: (event: T) => Date,
  { locale, timeZone }: { locale: string; timeZone: string },
) {
  const name = new Intl.DateTimeFormat(locale, {
    timeZone,
    month: "long",
    year: "numeric",
  });
  const months = new Map<string, { label: string; events: T[] }>();
  for (const event of [...events].sort(
    (a, b) => dateOf(b).getTime() - dateOf(a).getTime(),
  )) {
    const zoned = new TZDate(dateOf(event), timeZone);
    const key = `${zoned.getFullYear()}-${zoned.getMonth()}`;
    const month = months.get(key) ?? {
      label: capitalize(name.format(dateOf(event)), locale),
      events: [],
    };
    month.events.push(event);
    months.set(key, month);
  }
  return [...months].map(([key, month]) => ({ key, ...month }));
}
