import { StatusComponentFooter } from "@openstatus/ui/components/blocks/status-component";
import {
  StatusEventDate,
  StatusEventTimelineMaintenance,
  StatusEventTimelineReport,
} from "@openstatus/ui/components/blocks/status-events";
import { setDefaultOptions, subDays, subHours } from "date-fns";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, describe, expect, test } from "vitest";

import { DateFnsProvider } from "@/components/date-fns-provider";
import type { Locale } from "@/i18n/config";

// The blocks call date-fns without a locale: the page's language reaches them
// as the default that `DateFnsProvider` sets around every public page.
const render = (locale: Locale, node: React.ReactNode) =>
  renderToStaticMarkup(
    <DateFnsProvider locale={locale}>{node}</DateFnsProvider>,
  );

const resolved = subDays(new Date(), 2);
const report = (from: Date) => (
  <StatusEventTimelineReport
    updates={[
      { date: from, message: "", status: "investigating" },
      { date: resolved, message: "", status: "resolved" },
    ]}
  />
);
const footer = (
  <StatusComponentFooter
    data={Array.from({ length: 45 }, () => ({
      day: "2026-09-18",
      bar: [],
      card: [],
      events: [],
    }))}
  />
);
const maintenance = (
  <StatusEventTimelineMaintenance
    maintenance={{
      message: "",
      from: subHours(resolved, 2),
      to: resolved,
      maintenanceUpdates: [],
    }}
  />
);

afterAll(() => {
  setDefaultOptions({});
});

describe("relative times of a public page", () => {
  test("Portuguese", () => {
    expect(render("pt", <StatusEventDate date={resolved} />)).toContain(
      "há 2 dias",
    );
    expect(render("pt", footer)).toContain("há 45 dias");
    expect(render("pt", report(subHours(resolved, 2)))).toContain("(2 horas)");
    expect(render("pt", maintenance)).toContain("2 horas");
  });

  test("English as before", () => {
    expect(render("en", <StatusEventDate date={resolved} />)).toContain(
      "2 days ago",
    );
    expect(render("en", footer)).toContain("45 days ago");
    expect(render("en", report(subHours(resolved, 2)))).toContain("(2 hours)");
  });

  test.each(["en", "pt"] as const)(
    "a report resolved at once has no duration (%s)",
    (locale) => {
      expect(render(locale, report(resolved))).not.toContain("(0 ");
    },
  );
});
