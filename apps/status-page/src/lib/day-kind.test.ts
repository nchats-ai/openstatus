import { describe, expect, test } from "vitest";

import { worstDayKind } from "./day-kind";

describe("worstDayKind", () => {
  test("outage over degraded over maintenance over clear", () => {
    expect(worstDayKind(["clear", "maintenance", "degraded", "outage"])).toBe(
      "outage",
    );
    expect(worstDayKind(["maintenance", "degraded", "clear"])).toBe("degraded");
    expect(worstDayKind(["clear", "maintenance"])).toBe("maintenance");
    expect(worstDayKind(["empty", "clear"])).toBe("clear");
  });

  test("a day with nothing has no data", () => {
    expect(worstDayKind([])).toBe("empty");
  });
});
