import { afterEach, describe, expect, it, vi } from "vitest";

async function load(selfHost: string) {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_SELF_HOST", selfHost);
  return import("./avatar");
}

afterEach(() => vi.unstubAllEnvs());

describe("avatarUrl", () => {
  it("asks no other host on a self-hosted instance", async () => {
    const { avatarUrl } = await load("true");
    expect(avatarUrl("acme")).toMatch(/^data:image\/svg\+xml,/);
    expect(avatarUrl("acme")).toBe(avatarUrl("acme"));
    expect(avatarUrl("acme")).not.toBe(avatarUrl("other"));
  });

  it("keeps the hosted avatar elsewhere", async () => {
    const { avatarUrl } = await load("");
    expect(avatarUrl("acme")).toBe(
      "https://api.dicebear.com/9.x/glass/svg?seed=acme",
    );
  });
});
