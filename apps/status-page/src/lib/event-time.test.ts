import { describe, expect, test } from "vitest";

import { weekdayDate, withHourArticles } from "./event-time";

describe("withHourArticles", () => {
  test.each([
    ["00", "à 00:10", "da 00:00 às 02:00", "até a 00:30"],
    ["01", "à 01:50", "da 01:00 às 02:00", "até a 01:00"],
  ])("takes the singular at %sh", (_hour, at, span, until) => {
    const plural = (text: string) =>
      text.replace(/^à /, "às ").replace(/^da /, "das ").replace(" a ", " as ");
    for (const text of [at, span, until]) {
      expect(withHourArticles(plural(text), "pt")).toBe(text);
    }
  });

  test("keeps the plural from 2h on", () => {
    for (const text of ["às 02:00", "das 02:00 às 04:00", "até as 02:00"]) {
      expect(withHourArticles(text, "pt")).toBe(text);
    }
  });

  test("leaves other languages and words alone", () => {
    expect(withHourArticles("as 01:00", "en")).toBe("as 01:00");
    expect(withHourArticles("Mesas 01:00", "pt")).toBe("Mesas 01:00");
  });
});

describe("weekdayDate", () => {
  test("leaves «-feira» out in Portuguese", () => {
    const tuesday = new Date("2026-11-17T12:00:00Z");
    expect(weekdayDate(tuesday, "pt", "UTC")).toBe("Terça, 17 de nov.");
    expect(weekdayDate(tuesday, "en", "UTC")).toBe("Tuesday, Nov 17");
    expect(weekdayDate(tuesday, "de", "UTC")).toContain("Dienstag");
  });
});
