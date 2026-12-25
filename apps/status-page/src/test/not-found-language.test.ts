import { describe, expect, test } from "vitest";

import CatchAll from "@/app/(status-page)/[domain]/[locale]/(public)/[...rest]/page";
import { addressLocale, localeHome } from "@/lib/page-address";

describe("an unknown path", () => {
  test("answers 404", () => {
    expect(() => CatchAll()).toThrow("NEXT_NOT_FOUND");
  });

  test.each([
    ["/nothing-here", "pt", "pt"],
    ["/events/report/999", "pt", "pt"],
    ["/en/nothing-here", "en", "en"],
    ["/en/events/report/999", undefined, "en"],
  ])("of %s is answered in its own language", (path, route, expected) => {
    expect(addressLocale(localeHome(path), route)).toBe(expected);
  });
});
