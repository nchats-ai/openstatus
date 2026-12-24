import { afterEach, beforeEach, expect, test, vi } from "vitest";

const request = vi.fn(async () => new Response("{}"));

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal("fetch", request);
  vi.stubEnv("NODE_ENV", "production");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  request.mockClear();
});

async function trackOneEvent() {
  const { setupAnalytics } = await import("./server");
  const analytics = await setupAnalytics({
    userId: "usr_1",
    email: "person@example.com",
    location: "192.0.2.1",
  });
  await analytics.track({ name: "user_created", channel: "signup" });
}

test("an instance without a client ID sends nothing", async () => {
  vi.stubEnv("NEXT_PUBLIC_OPENPANEL_CLIENT_ID", "");
  await trackOneEvent();
  expect(request).not.toHaveBeenCalled();
});

test("an instance with a client ID sends its events", async () => {
  vi.stubEnv("NEXT_PUBLIC_OPENPANEL_CLIENT_ID", "client-1");
  vi.stubEnv("OPENPANEL_CLIENT_SECRET", "secret-1");
  await trackOneEvent();
  expect(request).toHaveBeenCalled();
});
