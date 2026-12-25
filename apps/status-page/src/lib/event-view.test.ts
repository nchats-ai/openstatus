import { describe, expect, it } from "vitest";

import { eventDuration, groupByMonth, reportLook } from "./event-view";

const at = (iso: string) => new Date(iso);

describe("eventDuration", () => {
  it("leaves out the units that are zero", () => {
    const from = at("2026-11-11T12:00:00Z");
    expect(eventDuration(from, at("2026-11-11T12:38:00Z"))).toBe("38 min");
    expect(eventDuration(from, at("2026-11-11T13:10:00Z"))).toBe("1 h 10 min");
    expect(eventDuration(from, at("2026-11-13T15:00:00Z"))).toBe("2 d 3 h");
  });
});

describe("groupByMonth", () => {
  it("takes the month of the page's zone, newest first", () => {
    const months = groupByMonth(
      [at("2026-10-15T12:00:00Z"), at("2026-11-01T01:00:00Z")],
      (date) => date,
      { locale: "en", timeZone: "America/Sao_Paulo" },
    );
    expect(months.map((m) => [m.label, m.events.length])).toEqual([
      ["October 2026", 2],
    ]);
  });
});

describe("reportLook", () => {
  it("takes the worst impact the report has now", () => {
    expect(
      reportLook({
        resolved: false,
        affected: [
          { impact: "degraded_performance" },
          { impact: "major_outage" },
        ],
      }).tone,
    ).toBe("bad");
    expect(reportLook({ resolved: false, affected: [] }).tone).toBe("info");
    expect(reportLook({ resolved: true, affected: [] }).tone).toBe("ok");
  });
});
