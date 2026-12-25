import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { READ_LIMIT_MS, withinReadLimit } from "./read-limit";

describe("withinReadLimit", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  test("gives the read's own answer or error, and leaves no timer", async () => {
    await expect(withinReadLimit(Promise.resolve("row"))).resolves.toBe("row");
    await expect(
      withinReadLimit(Promise.reject(new Error("down"))),
    ).rejects.toThrow("down");
    expect(vi.getTimerCount()).toBe(0);
  });

  test("ends a read that hangs", async () => {
    const read = expect(withinReadLimit(new Promise(() => {}))).rejects.toThrow(
      "No answer within",
    );
    await vi.advanceTimersByTimeAsync(READ_LIMIT_MS);
    await read;
  });
});
