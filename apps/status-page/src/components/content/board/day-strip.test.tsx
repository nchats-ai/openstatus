import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { DayStrip, type StripDay } from "./day-strip";

const days = (...kinds: StripDay["kind"][]): StripDay[] =>
  kinds.map((kind, i) => ({ kind, date: `day ${i + 1}` }));

describe("DayStrip", () => {
  it("is one tab stop, on the newest day, and names each day", () => {
    const html = renderToStaticMarkup(
      <DayStrip name="API" days={days("clear", "degraded", "maintenance")} />,
    );
    expect(html.match(/tabindex="0"/g)).toHaveLength(1);
    expect(html).toMatch(/tabindex="0" aria-label="day 3: Maintenance"/);
    expect(html).toContain(
      'aria-label="API: 1 day with an incident in 3 days"',
    );
  });

  it("says since when while only today has data", () => {
    const html = renderToStaticMarkup(
      <DayStrip
        name="API"
        days={days("empty", "empty", "clear")}
        since="Dec 24, 2026"
      />,
    );
    expect(html).toContain('aria-label="API: No data before Dec 24, 2026"');
  });
});
