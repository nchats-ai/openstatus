import { describe, expect, test } from "vitest";

import { openReportImpacts, updatesWithImpactChanges } from "./report-impacts";

describe("updatesWithImpactChanges", () => {
  test("resolves component names and keeps update fields", () => {
    const result = updatesWithImpactChanges({
      statusReportsToPageComponents: [
        { pageComponent: { id: 1, name: "API" } },
        { pageComponent: { id: 2, name: "Dashboard" } },
      ],
      statusReportUpdates: [
        {
          id: 10,
          message: "Investigating",
          statusReportUpdateToPageComponents: [
            { pageComponentId: 2, impact: "major_outage" as const },
            { pageComponentId: 1, impact: "operational" as const },
          ],
        },
      ],
    });
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe(10);
    expect(result[0].message).toBe("Investigating");
    expect(result[0].impactChanges).toEqual([
      { name: "Dashboard", impact: "major_outage" },
      { name: "API", impact: "operational" },
    ]);
  });

  test("falls back to the id for an unknown component", () => {
    const [update] = updatesWithImpactChanges({
      statusReportsToPageComponents: [],
      statusReportUpdates: [
        {
          statusReportUpdateToPageComponents: [
            { pageComponentId: 7, impact: "partial_outage" as const },
          ],
        },
      ],
    });
    expect(update.impactChanges).toEqual([
      { name: "#7", impact: "partial_outage" },
    ]);
  });

  test("returns an empty list without updates", () => {
    expect(
      updatesWithImpactChanges({
        statusReportsToPageComponents: [],
        statusReportUpdates: [],
      }),
    ).toEqual([]);
  });
});

describe("openReportImpacts", () => {
  type Impact =
    | "operational"
    | "degraded_performance"
    | "partial_outage"
    | "major_outage";

  function update(id: number, date: string, impacts: [number, Impact][]) {
    return {
      id,
      date: new Date(date),
      statusReportUpdateToPageComponents: impacts.map(
        ([pageComponentId, impact]) => ({ pageComponentId, impact }),
      ),
    };
  }

  function report(
    id: number,
    componentIds: number[],
    updates: ReturnType<typeof update>[],
  ) {
    return {
      id,
      statusReportsToPageComponents: componentIds.map((pageComponentId) => ({
        pageComponentId,
      })),
      statusReportUpdates: updates,
    };
  }

  const open = (id: number) => ({ id, type: "report" as const });

  test("takes the latest impact, not the peak", () => {
    const impacts = openReportImpacts({
      openEvents: [open(1)],
      statusReports: [
        report(
          1,
          [1],
          [
            // newest first, as the page output can list them
            update(2, "2026-10-02T00:00:00Z", [[1, "partial_outage"]]),
            update(1, "2026-10-01T00:00:00Z", [[1, "major_outage"]]),
          ],
        ),
      ],
    });
    expect([...impacts]).toEqual([[1, "partial_outage"]]);
  });

  test("takes the worst across open reports", () => {
    const impacts = openReportImpacts({
      openEvents: [open(1), open(2)],
      statusReports: [
        report(
          1,
          [1],
          [update(1, "2026-10-01T00:00:00Z", [[1, "partial_outage"]])],
        ),
        report(
          2,
          [1],
          [update(2, "2026-10-02T00:00:00Z", [[1, "degraded_performance"]])],
        ),
      ],
    });
    expect(impacts.get(1)).toBe("partial_outage");
  });

  test("ignores closed reports and events of other types", () => {
    const impacts = openReportImpacts({
      openEvents: [{ id: 1, type: "maintenance" }],
      statusReports: [
        report(
          1,
          [1],
          [update(1, "2026-10-01T00:00:00Z", [[1, "major_outage"]])],
        ),
      ],
    });
    expect(impacts.size).toBe(0);
  });

  test("leaves out a component the report no longer lists, or never rated", () => {
    const impacts = openReportImpacts({
      openEvents: [open(1)],
      statusReports: [
        report(
          1,
          [2],
          [update(1, "2026-10-01T00:00:00Z", [[1, "major_outage"]])],
        ),
      ],
    });
    expect(impacts.size).toBe(0);
  });
});
