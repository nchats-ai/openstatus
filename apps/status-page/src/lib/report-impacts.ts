import {
  currentImpactsFromUpdates,
  worstImpact,
} from "@openstatus/db/src/schema/page_components/constants";
import type { StatusReportImpact } from "@openstatus/ui/components/blocks/status.types";

type ReportWithImpactRows<U> = {
  statusReportsToPageComponents: {
    pageComponent: { id: number; name: string };
  }[];
  statusReportUpdates: U[];
};

/**
 * Maps a report's update impact rows to the `impactChanges` shape consumed by
 * the timeline blocks, resolving component names from the report associations.
 */
export function updatesWithImpactChanges<
  U extends {
    statusReportUpdateToPageComponents: {
      pageComponentId: number;
      impact: StatusReportImpact;
    }[];
  },
>(report: ReportWithImpactRows<U>) {
  const nameById = new Map(
    report.statusReportsToPageComponents.map((a) => [
      a.pageComponent.id,
      a.pageComponent.name,
    ]),
  );
  return report.statusReportUpdates.map((update) => ({
    ...update,
    impactChanges: update.statusReportUpdateToPageComponents.map((ci) => ({
      name: nameById.get(ci.pageComponentId) ?? `#${ci.pageComponentId}`,
      impact: ci.impact,
    })),
  }));
}

type OpenReportsPage = {
  openEvents: { id: number; type: "maintenance" | "incident" | "report" }[];
  statusReports: {
    id: number;
    statusReportsToPageComponents: { pageComponentId: number }[];
    statusReportUpdates: {
      id: number;
      date: Date;
      statusReportUpdateToPageComponents: {
        pageComponentId: number;
        impact: StatusReportImpact;
      }[];
    }[];
  }[];
};

/**
 * Component id → the worst impact it has now across the open reports, so the
 * page can tell a partial outage from degraded performance. "Open" is what
 * `openEvents` says. A component that no impact row names is absent.
 */
export function openReportImpacts({
  openEvents,
  statusReports,
}: OpenReportsPage): Map<number, StatusReportImpact> {
  const openIds = new Set(
    openEvents.filter((e) => e.type === "report").map((e) => e.id),
  );
  const worst = new Map<number, StatusReportImpact>();
  for (const report of statusReports) {
    if (!openIds.has(report.id)) continue;
    const current = currentImpactsFromUpdates(
      report.statusReportUpdates.map((u) => ({
        id: u.id,
        date: u.date,
        componentImpacts: u.statusReportUpdateToPageComponents,
      })),
    );
    for (const { pageComponentId } of report.statusReportsToPageComponents) {
      const impact = current.get(pageComponentId);
      if (!impact) continue;
      worst.set(
        pageComponentId,
        worstImpact([worst.get(pageComponentId) ?? "operational", impact]),
      );
    }
  }
  return worst;
}
