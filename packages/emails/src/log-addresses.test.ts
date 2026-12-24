import "./test-preload.ts";
import { inspect } from "node:util";

import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { EmailClient } from "./client";

const ADDRESS = "reader@example.com";
const LINK = "https://status.example.com/verify/t";

const client = new EmailClient({
  apiKey: "re_test_123",
  retryBackoff: "0 millis",
});
const logged: unknown[][] = [];

beforeEach(() => {
  logged.length = 0;
  for (const level of ["log", "error"] as const) {
    vi.spyOn(console, level).mockImplementation((...line) => {
      logged.push(line);
    });
  }
});

afterEach(() => {
  vi.restoreAllMocks();
});

it.each([
  ["sent", null],
  [
    "refused",
    { name: "application_error", message: `Cannot send to ${ADDRESS}` },
  ],
])("logs no reader's address when an e-mail is %s", async (_, error) => {
  vi.spyOn(client.client, "post").mockResolvedValue({
    data: error ? null : { id: "email_1" },
    error,
    headers: null,
  } as never);

  await client.sendPageSubscription({
    to: ADDRESS,
    token: "t",
    pageSlug: "acme",
    page: "Acme",
    link: LINK,
  });
  await client.sendStatusPageMagicLink({
    to: ADDRESS,
    page: "Acme",
    link: LINK,
  });

  expect(logged).toHaveLength(2);
  expect(inspect(logged, { depth: null })).not.toContain(ADDRESS);
});

it("logs no reader's address when a page update cannot be sent", async () => {
  vi.spyOn(client.client.batch, "send").mockRejectedValue(
    new Error(`Cannot send to ${ADDRESS}`),
  );

  await client.sendPageUpdate({
    subscribers: [{ email: ADDRESS, token: "t" }],
    pageTitle: "Acme",
    pageSlug: "acme",
    reportTitle: "Outage",
    status: "investigating",
    date: new Date().toISOString(),
    message: "We are looking into it.",
    pageComponents: [],
  });

  expect(inspect(logged, { depth: null })).toContain("page update batch");
  expect(inspect(logged, { depth: null })).not.toContain(ADDRESS);
});
