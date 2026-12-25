import { describe, expect, it } from "vitest";

import { reportLook } from "./event-view";
import {
  componentState,
  dayEvents,
  dayKind,
  openReports,
  recentReports,
  reportTone,
  showsDaysBefore,
} from "./home-board";

const at = (text: string) => new Date(`${text}Z`);

function report(
  id: number,
  updates: [
    "investigating" | "monitoring" | "resolved",
    string,
    "major_outage" | "operational",
  ][],
) {
  return {
    id,
    title: `Report ${id}`,
    statusReportsToPageComponents: [
      { pageComponentId: 1, pageComponent: { id: 1, name: "WhatsApp" } },
    ],
    statusReportUpdates: updates.map(([status, date, impact], index) => ({
      id: index + 1,
      date: at(date),
      status,
      message: status,
      statusReportUpdateToPageComponents: [{ pageComponentId: 1, impact }],
    })),
  };
}

const page = {
  openEvents: [{ id: 1, type: "report" as const }],
  maintenances: [],
  statusReports: [
    report(1, [["investigating", "2026-11-11T09:42:00", "major_outage"]]),
    report(2, [
      ["investigating", "2026-11-06T10:00:00", "major_outage"],
      ["resolved", "2026-11-06T10:38:00", "operational"],
    ]),
    report(3, [["resolved", "2026-10-01T10:00:00", "operational"]]),
  ],
};

describe("home board", () => {
  it("gives a day its worst segment", () => {
    expect(dayKind([{ status: "success" }, { status: "error" }])).toBe(
      "outage",
    );
    expect(dayKind([{ status: "empty" }])).toBe("empty");
  });

  it("prefers an open report's impact over the flat status", () => {
    expect(componentState("degraded", "partial_outage")).toBe("partial_outage");
    expect(componentState("info", undefined)).toBe("maintenance");
  });

  it("draws an open report with its latest stage and impacts", () => {
    const [open] = openReports(page, [1]);
    expect(open.stage).toBe("investigating");
    expect(open.impacts).toEqual([
      { id: 1, name: "WhatsApp", impact: "major_outage" },
    ]);
  });

  it("keeps the incidents resolved in the last seven days", () => {
    const recent = recentReports(page, [1], at("2026-11-11T12:00:00"));
    expect(recent.map((r) => r.id)).toEqual([2]);
  });

  const noted = report(4, [
    ["investigating", "2026-11-01T10:00:00", "major_outage"],
    ["resolved", "2026-11-01T11:00:00", "operational"],
    ["resolved", "2026-11-08T09:00:00", "operational"],
  ]);

  it("resolves at the first of the trailing resolved updates", () => {
    const now = at("2026-11-08T10:00:00");
    const [recent] = recentReports(
      { ...page, statusReports: [noted] },
      [1],
      now,
    );
    expect(recent.resolved).toEqual(at("2026-11-01T11:00:00"));
    // a later note does not bring it back into the week
    expect(
      recentReports(
        { ...page, statusReports: [noted] },
        [1],
        at("2026-11-09T12:00:00"),
      ),
    ).toEqual([]);
  });

  const event = (
    type: "report" | "maintenance",
    from: string,
    to: string | null,
  ) => ({ id: 4, name: type, type, from: at(from), to: to ? at(to) : null });

  it("times a day's report by when it was resolved", () => {
    const [day] = dayEvents(
      "outage",
      [event("report", "2026-11-01T10:00:00", "2026-11-08T09:00:00")],
      [noted],
      at("2026-11-08T12:00:00"),
    );
    expect(day.ended).toEqual(at("2026-11-01T11:00:00"));
  });

  it("says nothing has lasted before it ended", () => {
    const planned = event(
      "maintenance",
      "2026-11-11T10:00:00",
      "2026-11-11T14:00:00",
    );
    const now = at("2026-11-11T12:00:00");
    expect(dayEvents("maintenance", [planned], [], now)[0].ended).toBe(
      undefined,
    );
    expect(
      dayEvents("maintenance", [planned], [], at("2026-11-11T15:00:00"))[0]
        .ended,
    ).toEqual(at("2026-11-11T14:00:00"));
  });

  it("names no report on a day it left the service working", () => {
    const events = [
      event("report", "2026-11-11T09:42:00", null),
      event("maintenance", "2026-11-11T10:00:00", "2026-11-11T11:00:00"),
    ];
    const now = at("2026-11-11T12:00:00");
    expect(dayEvents("clear", events, [], now).map((e) => e.title)).toEqual([
      "maintenance",
    ]);
    expect(dayEvents("degraded", events, [], now)).toHaveLength(2);
  });

  it("tells days before the page from days before a later service", () => {
    const days = [
      { day: "2026-11-09T00:00:00.000Z", kind: "empty" as const },
      { day: "2026-11-10T00:00:00.000Z", kind: "clear" as const },
    ];
    const zone = "America/Sao_Paulo";
    // 02:00 UTC on the 10th is still the 9th there
    expect(showsDaysBefore(at("2026-11-10T02:00:00"), days, zone)).toBe(false);
    expect(showsDaysBefore(at("2026-11-10T12:00:00"), days, zone)).toBe(true);
  });

  it("warns of a report written without impacts, naming its services", () => {
    const legacy = report(1, [
      ["investigating", "2026-11-11T09:42:00", "major_outage"],
    ]);
    for (const update of legacy.statusReportUpdates) {
      update.statusReportUpdateToPageComponents = [];
    }
    const [open] = openReports({ ...page, statusReports: [legacy] }, [1]);
    expect(open.unrated).toEqual(["WhatsApp"]);
    expect(reportTone(open)).toBe("warn");
    expect(reportTone({ impacts: [], unrated: [] })).toBe("info");
    expect(reportLook({ resolved: false, affected: [{}] }).tone).toBe("warn");
  });
});
