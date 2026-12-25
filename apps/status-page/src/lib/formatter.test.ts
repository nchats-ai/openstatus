import { describe, expect, test } from "vitest";

import {
  formatDate,
  formatDateRange,
  formatDateRangeParts,
  formatDateTime,
  formatMilliseconds,
  formatMillisecondsRange,
  formatNumber,
  formatPercentage,
  formatStamp,
  formatTime,
  formatTimestamp,
  localizeUptime,
  zoneName,
} from "./formatter";

// Timestamps render in UTC unless a zone is given, never in the viewer's
// local timezone, so every viewer sees the same time (see #2302).
describe("formatter UTC rendering", () => {
  describe("formatDate", () => {
    test("renders the UTC day with a long month", () => {
      expect(formatDate(new Date("2024-01-15T14:30:00Z"))).toBe(
        "January 15, 2024",
      );
    });

    test("honors a short month override", () => {
      expect(
        formatDate(new Date("2024-01-15T14:30:00Z"), { month: "short" }),
      ).toBe("Jan 15, 2024");
    });

    test("keeps a late-UTC timestamp on its UTC day", () => {
      expect(formatDate(new Date("2024-01-15T23:30:00Z"))).toBe(
        "January 15, 2024",
      );
    });

    test("renders the day of the requested zone", () => {
      // 22:30 UTC on the 15th is already the 16th in Tokyo
      expect(
        formatDate(new Date("2024-01-15T22:30:00Z"), {
          timeZone: "Asia/Tokyo",
        }),
      ).toBe("January 16, 2024");
    });
  });

  describe("formatDateTime", () => {
    test("renders the UTC wall-clock time", () => {
      expect(formatDateTime(new Date("2024-01-15T14:30:00Z"))).toBe(
        "January 15 at 2:30 PM",
      );
    });

    test("renders the wall-clock time of the requested zone", () => {
      expect(
        formatDateTime(
          new Date("2024-01-15T22:30:00Z"),
          undefined,
          "Asia/Tokyo",
        ),
      ).toBe("January 16 at 7:30 AM");
    });
  });

  describe("formatTime", () => {
    test("renders the UTC wall-clock time", () => {
      expect(formatTime(new Date("2024-01-15T14:30:00Z"))).toBe("2:30 PM");
    });

    test("does not shift a late-UTC time into the next day's hours", () => {
      expect(formatTime(new Date("2024-01-15T23:30:00Z"))).toBe("11:30 PM");
    });
  });
});

describe("formatTimestamp", () => {
  const date = new Date("2024-01-15T22:30:00Z");

  test("renders the compact banner stamp in UTC by default", () => {
    expect(formatTimestamp(date)).toBe("Jan 15, 2024 22:30");
  });

  test("renders the wall-clock time of the requested zone", () => {
    expect(formatTimestamp(date, "Asia/Tokyo")).toBe("Jan 16, 2024 07:30");
    expect(formatTimestamp(date, "America/New_York")).toBe(
      "Jan 15, 2024 17:30",
    );
  });

  test("appends seconds for the hover card rows", () => {
    const at = new Date("2024-01-15T22:30:05Z");
    expect(formatTimestamp(at, "Asia/Tokyo", true)).toBe(
      "Jan 16, 2024 07:30:05",
    );
  });
});

describe("formatMilliseconds", () => {
  test("renders sub-second values with the millisecond unit", () => {
    expect(formatMilliseconds(111)).toBe("111 ms");
  });

  test("converts values above 1000ms to seconds", () => {
    expect(formatMilliseconds(1500)).toBe("1.5 sec");
  });
});

describe("formatMillisecondsRange", () => {
  // Regression: both endpoints below 1000ms must stay in milliseconds — the
  // `min` side was previously divided by 1000, rendering 111ms as "0.111".
  test("keeps both endpoints in milliseconds when both are below 1000", () => {
    expect(formatMillisecondsRange(111, 155)).toBe("111 - 155 ms");
  });

  test("does not divide the min endpoint by 1000 for sub-second ranges", () => {
    expect(formatMillisecondsRange(111, 155)).not.toContain("0.111");
  });

  test("shares the seconds unit when both endpoints exceed 1000", () => {
    expect(formatMillisecondsRange(1500, 2300)).toBe("1.5 - 2.3 sec");
  });

  test("formats each endpoint with its own unit for a mixed range", () => {
    expect(formatMillisecondsRange(500, 1500)).toBe("500 ms - 1.5 sec");
  });
});

describe("formatDateRange", () => {
  test("collapses the `to` side to a time when both fall on the same UTC day", () => {
    expect(
      formatDateRange(
        new Date("2024-01-15T10:00:00Z"),
        new Date("2024-01-15T15:00:00Z"),
      ),
    ).toBe("January 15 at 10:00 AM - 3:00 PM");
  });

  test("renders date-only when the range spans whole UTC days", () => {
    expect(
      formatDateRange(
        new Date("2024-01-15T00:00:00.000Z"),
        new Date("2024-01-17T23:59:59.999Z"),
      ),
    ).toBe("January 15, 2024 - January 17, 2024");
  });

  test("keeps both timestamps for a partial multi-day range", () => {
    expect(
      formatDateRange(
        new Date("2024-01-15T10:00:00Z"),
        new Date("2024-01-17T12:00:00Z"),
      ),
    ).toBe("January 15 at 10:00 AM - January 17 at 12:00 PM");
  });

  test("renders a single timestamp when from and to are equal", () => {
    const date = new Date("2024-01-15T10:00:00Z");
    expect(formatDateRange(date, date)).toBe("January 15 at 10:00 AM");
  });

  test("renders `Until` for an open-start range", () => {
    expect(formatDateRange(undefined, new Date("2024-01-15T15:00:00Z"))).toBe(
      "Until January 15 at 3:00 PM",
    );
  });

  test("renders `Since` for an open-end range", () => {
    expect(formatDateRange(new Date("2024-01-15T10:00:00Z"), undefined)).toBe(
      "Since January 15 at 10:00 AM",
    );
  });

  test("renders `All time` when no bounds are given", () => {
    expect(formatDateRange()).toBe("All time");
  });

  describe("in a time zone", () => {
    // 01:00-05:00 on Jan 16 in Tokyo, still Jan 15 in UTC
    const from = new Date("2024-01-15T16:00:00Z");
    const to = new Date("2024-01-15T20:00:00Z");

    test("collapses a range that is one day in the zone", () => {
      expect(formatDateRange(from, to, undefined, "Asia/Tokyo")).toBe(
        "January 16 at 1:00 AM - 5:00 AM",
      );
      expect(formatDateRange(from, to)).toBe("January 15 at 4:00 PM - 8:00 PM");
    });

    test("renders date-only when the range spans whole days in the zone", () => {
      expect(
        formatDateRange(
          new Date("2024-01-14T15:00:00.000Z"),
          new Date("2024-01-17T14:59:59.999Z"),
          undefined,
          "Asia/Tokyo",
        ),
      ).toBe("January 15, 2024 - January 17, 2024");
    });
  });
});

describe("formatDateRangeParts", () => {
  test("collapses the `to` side to a time on the same UTC day", () => {
    expect(
      formatDateRangeParts(
        new Date("2024-01-15T10:00:00Z"),
        new Date("2024-01-15T15:00:00Z"),
      ),
    ).toEqual({ from: "January 15 at 10:00 AM", to: "3:00 PM" });
  });

  test("renders date-only parts for whole UTC days", () => {
    expect(
      formatDateRangeParts(
        new Date("2024-01-15T00:00:00.000Z"),
        new Date("2024-01-17T23:59:59.999Z"),
      ),
    ).toEqual({ from: "January 15, 2024", to: "January 17, 2024" });
  });

  test("keeps both timestamps for a partial multi-day range", () => {
    expect(
      formatDateRangeParts(
        new Date("2024-01-15T10:00:00Z"),
        new Date("2024-01-17T12:00:00Z"),
      ),
    ).toEqual({
      from: "January 15 at 10:00 AM",
      to: "January 17 at 12:00 PM",
    });
  });
});

describe("formatter in Portuguese", () => {
  const date = new Date("2024-01-15T14:30:05Z");

  test("writes dates the pt-BR way", () => {
    expect(formatDate(date, { locale: "pt" })).toBe("15 de janeiro de 2024");
    expect(formatTimestamp(date, "UTC", true, "pt")).toBe(
      "15 de jan. de 2024 14:30:05",
    );
  });

  test("translates the words of an open-ended range", () => {
    expect(formatDateRange(undefined, date, "pt")).toMatch(/^Até /);
    expect(formatDateRange(date, undefined, "pt")).toMatch(/^Desde /);
    expect(formatDateRange(undefined, undefined, "pt")).toBe("Todo o período");
  });

  test("uses a decimal comma", () => {
    expect(formatPercentage(0.99987, 2, "pt")).toBe("99,99%");
    expect(formatNumber(1234.5, undefined, "pt")).toBe("1.234,5");
    expect(localizeUptime("99.98%", "pt")).toBe("99,98%");
  });

  test("leaves the other languages in en-US", () => {
    expect(formatNumber(1234.5, undefined, "fr")).toBe("1,234.5");
    expect(localizeUptime("99.98%", "de")).toBe("99.98%");
    expect(formatTimestamp(date, "UTC", false, "fr")).toBe(
      "Jan 15, 2024 14:30",
    );
  });
});

describe("zoneName", () => {
  const at = new Date("2026-11-11T12:00:00Z");

  test("leaves «Padrão» out in Portuguese only", () => {
    expect(zoneName("America/Sao_Paulo", "pt", at)).toBe(
      "Horário de Brasília (BRT)",
    );
    expect(zoneName("America/Sao_Paulo", "en", at)).toMatch(
      /^Brasilia Standard Time/,
    );
  });

  test("keeps a zone named without «Padrão»", () => {
    expect(zoneName("Europe/Lisbon", "pt", at)).toMatch(
      /^Horário da Europa Ocidental \(/,
    );
  });
});

describe("formatStamp", () => {
  const at = new Date("2026-11-11T12:42:00Z");

  test("names the zone in the page's language", () => {
    expect(formatStamp(at, "de", "Europe/Berlin")).toBe(
      "11. Nov. 2026, 13:42 (MEZ)",
    );
  });

  test("keeps the English and Portuguese names", () => {
    expect(formatStamp(at, "en", "Europe/Berlin")).toBe(
      "Nov 11, 2026, 13:42 (GMT+1)",
    );
    expect(formatStamp(at, "pt", "America/Sao_Paulo")).toBe(
      "11 de nov. de 2026, 09:42 (BRT)",
    );
  });
});
