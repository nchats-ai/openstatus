import { describe, expect, test, vi } from "vitest";

import { hostPageLanguages } from "./alternates-metadata";

vi.mock("@/lib/mounted-page", () => ({
  listHostPages: async () => {
    throw new Error("database unavailable");
  },
}));
vi.mock("@/lib/trpc/server", () => ({ getQueryClient: vi.fn(), trpc: {} }));

describe("hostPageLanguages", () => {
  test("offers no other language when the lookup fails", async () => {
    await expect(
      hostPageLanguages({ slug: "acme", customDomain: "status.acme.com" }),
    ).resolves.toBeUndefined();
  });
});
