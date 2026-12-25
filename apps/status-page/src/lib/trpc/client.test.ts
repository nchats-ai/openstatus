import { afterEach, describe, expect, test, vi } from "vitest";

import { makeQueryClient } from "./client";
import { retryRead } from "./retry";

const retryOf = () => makeQueryClient().getDefaultOptions().queries?.retry;

afterEach(() => vi.unstubAllGlobals());

describe("makeQueryClient", () => {
  test("retries by the read rule in the browser", () => {
    vi.stubGlobal("window", {});
    expect(retryOf()).toBe(retryRead);
  });

  test("asks once in a server render", () => {
    vi.stubGlobal("window", undefined);
    expect(retryOf()).toBe(false);
  });
});
