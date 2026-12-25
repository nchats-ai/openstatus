/**
 * What the home draws, from the page's data: the services with their state now
 * and their days, the open events, the maintenances ahead and the last week's
 * resolved incidents. Words stay with the components; this stays pure.
 */
import { currentImpactsFromUpdates } from "@openstatus/db/src/schema/page_components/constants";
import type {
  StatusReportImpact,
  StatusReportUpdateType,
} from "@openstatus/ui/components/blocks/status.types";

import { type DayKind, worstDayKind } from "./day-kind";
import { resolvedAt } from "./event-view";
import { calendarDay, type ComponentState, type Tone } from "./home-summary";

export const WEEK_MS = 7 * 86_400_000;

type BarStatus = "success" | "degraded" | "error" | "info" | "empty";

const BAR_KINDS: Record<BarStatus, DayKind> = {
  success: "clear",
  degraded: "degraded",
  error: "outage",
  info: "maintenance",
  empty: "empty",
};

export function dayKind(bar: { status: BarStatus }[]): DayKind {
  return worstDayKind(bar.map((segment) => BAR_KINDS[segment.status]));
}

interface DayEvent {
  id: number;
  name: string;
  type: "maintenance" | "incident" | "report";
  from: Date;
  to: Date | null;
}

/**
 * What a day's card names. A day drawn clear names no incident: the data lists
 * an open report on days it left the service working. `ended` is set only for
 * what is over.
 */
export function dayEvents(
  kind: DayKind,
  events: DayEvent[],
  reports: Pick<ReportData, "id" | "statusReportUpdates">[],
  now: Date,
) {
  return events
    .filter((event) => kind !== "clear" || event.type === "maintenance")
    .map((event) => {
      const report =
        event.type === "report"
          ? reports.find((r) => r.id === event.id)
          : undefined;
      const end = report ? resolvedAt(report.statusReportUpdates) : event.to;
      return {
        title: event.name,
        from: event.from,
        ended: end && end <= now ? end : undefined,
      };
    });
}

type ComponentStatus = "success" | "degraded" | "error" | "info";

const STATUS_STATES: Record<ComponentStatus, ComponentState> = {
  success: "operational",
  degraded: "degraded_performance",
  error: "major_outage",
  info: "maintenance",
};

/** An open report's impact says more than the component's flat status. */
export function componentState(
  status: ComponentStatus,
  impact: StatusReportImpact | undefined,
): ComponentState {
  if (impact && impact !== "operational") return impact;
  // the status of a report with no impact left is already `success`
  return STATUS_STATES[status];
}

interface ReportData {
  id: number;
  title: string;
  statusReportsToPageComponents: {
    pageComponentId: number;
    pageComponent: { id: number; name: string };
  }[];
  statusReportUpdates: {
    id: number;
    date: Date;
    status: StatusReportUpdateType;
    message: string;
    statusReportUpdateToPageComponents: {
      pageComponentId: number;
      impact: StatusReportImpact;
    }[];
  }[];
}

interface MaintenanceData {
  id: number;
  title: string;
  message: string;
  from: Date;
  to: Date;
  maintenancesToPageComponents: {
    pageComponent: { id: number; name: string };
  }[];
}

interface PageData {
  openEvents: { id: number; type: "maintenance" | "incident" | "report" }[];
  statusReports: ReportData[];
  maintenances: MaintenanceData[];
}

function byDate<T extends { id: number; date: Date }>(a: T, b: T) {
  return a.date.getTime() - b.date.getTime() || a.id - b.id;
}

export function openReports(page: PageData, order: number[]) {
  const open = new Set(
    page.openEvents.filter((e) => e.type === "report").map((e) => e.id),
  );
  const rank = (id: number) => order.indexOf(id);
  return page.statusReports
    .filter((report) => open.has(report.id))
    .flatMap((report) => {
      const updates = [...report.statusReportUpdates].sort(byDate);
      const first = updates[0];
      const last = updates[updates.length - 1];
      if (!first || !last) return [];
      const current = currentImpactsFromUpdates(
        updates.map((u) => ({
          id: u.id,
          date: u.date,
          componentImpacts: u.statusReportUpdateToPageComponents,
        })),
      );
      const impacts = report.statusReportsToPageComponents
        .flatMap(({ pageComponent }) => {
          const impact = current.get(pageComponent.id);
          return impact && impact !== "operational"
            ? [{ id: pageComponent.id, name: pageComponent.name, impact }]
            : [];
        })
        .sort((a, b) => rank(a.id) - rank(b.id));
      // written before updates carried impacts: the services it names are
      // all that is known
      const unrated = updates.every(
        (u) => u.statusReportUpdateToPageComponents.length === 0,
      )
        ? serviceNames(report.statusReportsToPageComponents, order)
        : [];
      return [
        {
          id: report.id,
          title: report.title,
          started: first.date,
          stage: last.status,
          updated: last.date,
          message: last.message,
          impacts,
          unrated,
        },
      ];
    })
    .sort((a, b) => a.started.getTime() - b.started.getTime() || a.id - b.id);
}

export function reportTone({
  impacts,
  unrated,
}: {
  impacts: { impact: StatusReportImpact }[];
  unrated: string[];
}): Tone {
  if (impacts.some((i) => i.impact === "major_outage")) return "bad";
  return impacts.length > 0 || unrated.length > 0 ? "warn" : "info";
}

export function serviceNames(
  items: { pageComponent: { id: number; name: string } }[],
  order: number[],
) {
  return items
    .map((item) => item.pageComponent)
    .sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id))
    .map((component) => component.name);
}

/** The incidents resolved within the last seven days, newest first. */
export function recentReports(page: PageData, order: number[], now: Date) {
  const since = now.getTime() - WEEK_MS;
  return page.statusReports
    .flatMap((report) => {
      const updates = [...report.statusReportUpdates].sort(byDate);
      const first = updates[0];
      const resolved = resolvedAt(updates);
      if (!first || !resolved || resolved.getTime() < since) return [];
      return [
        {
          id: report.id,
          title: report.title,
          started: first.date,
          resolved,
          services: serviceNames(report.statusReportsToPageComponents, order),
        },
      ];
    })
    .sort((a, b) => b.started.getTime() - a.started.getTime() || b.id - a.id);
}

export function runningMaintenances(page: PageData, now: Date) {
  return page.maintenances
    .filter((m) => m.from <= now && m.to > now)
    .sort((a, b) => a.from.getTime() - b.from.getTime());
}

export function plannedMaintenances(page: PageData, now: Date) {
  return page.maintenances
    .filter((m) => m.from > now)
    .sort((a, b) => a.from.getTime() - b.from.getTime());
}

/** Whether the calendar shows days from before the page had anything to say. */
export function showsDaysBefore(
  since: Date,
  days: { day: string; kind: DayKind }[],
  timeZone: string,
) {
  // the days are keyed by their date at UTC midnight
  const first = calendarDay(since, timeZone);
  return days.some((d) => d.kind === "empty" && Date.parse(d.day) < first);
}

/** The earliest creation date of the page's services. */
export function publishingSince(components: { createdAt: Date | null }[]) {
  const times = components.flatMap((c) =>
    c.createdAt ? [c.createdAt.getTime()] : [],
  );
  return times.length > 0 ? new Date(Math.min(...times)) : undefined;
}
