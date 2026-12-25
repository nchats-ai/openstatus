import { describe, expect, test } from "vitest";

import { loadAddressMessages } from "./address-messages";

describe("loadAddressMessages", () => {
  test("gives the address's own language", async () => {
    const messages = { key: "value" };
    await expect(
      loadAddressMessages("pt", async () => ({ default: messages })),
    ).resolves.toEqual({ locale: "pt", messages });
  });

  test("falls back to the default language when they cannot be fetched", async () => {
    const loaded = await loadAddressMessages("pt", () =>
      Promise.reject(new Error("Failed to fetch")),
    );
    expect(loaded.locale).toBe("en");
    expect(Object.values(loaded.messages).length).toBeGreaterThan(0);
  });
});
