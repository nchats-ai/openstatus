// RFC 8058: the mail service posts to the address in these headers, so they
// have to reach the API on every e-mail of a subscription, and on no other.
import "./test-preload.ts";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { EmailClient } from "./client";

const TOKENS = [
  "0b9f1c3e-5d1a-4c55-9d53-0f4c1f6f1a01",
  "0b9f1c3e-5d1a-4c55-9d53-0f4c1f6f1a02",
];

const subscribers = TOKENS.map((token, i) => ({
  email: `visitor-${i}@example.com`,
  token,
}));

const update = {
  pageTitle: "Acme",
  reportTitle: "API unavailable",
  status: "monitoring" as const,
  date: "2026-09-18T12:37:00Z",
  message: "We are on it.",
  pageComponents: ["API"],
};

type Sent = { to: string; headers?: Record<string, string> };

const client = new EmailClient({ apiKey: "re_test_123" });
let sent: Sent[] = [];

beforeEach(() => {
  sent = [];
  vi.spyOn(console, "log").mockImplementation(() => {});
  // below the SDK's `send`, so this is what goes to the API
  vi.spyOn(client.client, "post").mockImplementation(async (_path, body) => {
    sent.push(...([body].flat() as Sent[]));
    return { data: { id: "email_1" }, error: null, headers: null } as never;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

type Page = { pageSlug: string; customDomain?: string | null };

const kinds: Record<string, (page: Page) => Promise<unknown>> = {
  "subscription confirmation": async (page) => {
    for (const { email, token } of subscribers) {
      await client.sendPageSubscription({
        ...page,
        to: email,
        token,
        page: "Acme",
        link: "https://status.example.com/verify/t",
      });
    }
  },
  "page update": (page) =>
    client.sendPageUpdate({ ...update, ...page, subscribers }),
  "page update batch": (page) =>
    client.sendPageUpdateBatch({
      ...update,
      ...page,
      subscribers,
      idempotencyKey: "k",
    }),
};

describe.each(Object.entries(kinds))("%s", (_, send) => {
  test.each([
    ["by slug", { pageSlug: "acme" }, "acme.example.com"],
    [
      "with a custom domain",
      { pageSlug: "acme", customDomain: "status.acme.com" },
      "status.acme.com",
    ],
    [
      "under a path",
      { pageSlug: "acme-en", customDomain: "status.acme.com/en" },
      "status.acme.com",
    ],
  ])("of a page %s", async (_label, page, host) => {
    await send(page);
    expect(sent.map(({ to, headers }) => ({ to, headers }))).toEqual(
      subscribers.map(({ email, token }) => ({
        to: email,
        headers: {
          "List-Unsubscribe": `<https://${host}/api/unsubscribe/${token}>`,
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        },
      })),
    );
  });

  test.each([
    "a.b>, <mailto:other?subject=x",
    "a.b>, <mailto:other@example.com",
    "status.acme.com@example.com",
  ])("of a page whose domain is not one (%s) carries none", async (domain) => {
    await send({ pageSlug: "acme", customDomain: domain });
    expect(sent.length).toBe(subscribers.length);
    expect(JSON.stringify(sent.map(({ headers }) => headers))).not.toContain(
      "List-Unsubscribe",
    );
  });
});

test("no other e-mail carries them", async () => {
  const to = "someone@example.com";
  const link = "https://status.example.com/verify/t";
  await client.sendStatusPageMagicLink({ to, page: "Acme", link });
  await client.sendDashboardMagicLink({ to, link });
  await client.sendTeamInvitation({ to, token: "t", invitedBy: "Sam" });
  await client.sendMonitorAlert({ to, type: "alert", monitorId: 1 });
  await client.sendPrivateLocationAlert({
    to: [to],
    locationName: "office",
    status: "error",
    lastSeenAt: new Date("2026-09-18T12:37:00Z"),
  });
  await client.sendWebhookEndpointDisabled({
    to: [to],
    endpointHost: "hooks.example.com",
    reason: "gone",
    disabledAt: new Date("2026-09-18T12:37:00Z"),
  });
  expect(sent).toHaveLength(6);
  expect(sent.filter(({ headers }) => headers)).toEqual([]);
});
