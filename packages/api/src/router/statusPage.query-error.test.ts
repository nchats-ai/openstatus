import { inspect } from "node:util";

import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { NextRequest } from "next/server.js";
import superjson from "superjson";
import { afterEach, describe, expect, test, vi } from "vitest";

import { statusPageAppRouter } from "../status-page";
import { createInnerTRPCContext } from "../trpc";
import { createTRPCOnError } from "../trpc-errors";

const EMAIL = "reader@example.com";
const SQL = "insert into audit_log (before) values (?)";

// Every read and write below fails as a query does, whatever the database holds.
const failedQuery = vi.hoisted(() => () => {
  const error = Object.assign(
    new Error(
      "Failed query: insert into audit_log (before) values (?)\nparams: reader@example.com",
      { cause: new Error("SQLITE_BUSY: database is locked") },
    ),
    {
      query: "insert into audit_log (before) values (?)",
      params: ["reader@example.com"],
    },
  );
  return Promise.reject(error);
});

vi.mock("@openstatus/services/page-subscriber", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getSubscriberByToken: failedQuery,
  updateSubscriberScope: failedQuery,
  verifySelfSignupSubscriber: failedQuery,
  unsubscribeSubscriber: failedQuery,
}));

vi.mock("@openstatus/services/public-status-page", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getPublicStatusPage: failedQuery,
  getPublicStatusPageLight: failedQuery,
  getPublicStatusPageGate: failedQuery,
}));

afterEach(() => {
  vi.restoreAllMocks();
});

const slug = "acme";
const token = "00000000-0000-4000-8000-000000000000";

const queries: [string, unknown][] = [
  ["get", { slug }],
  ["getLight", { slug }],
  ["getGate", { slug }],
  ["getSubscriptionByToken", { slug, token }],
  ["getSubscriberByToken", { token, domain: slug }],
];
const mutations: [string, unknown][] = [
  [
    "updateSubscription",
    { slug, token, subscribeComponents: false, pageComponents: [] },
  ],
  ["verifyEmail", { slug, token }],
  ["unsubscribe", { token, domain: slug }],
];

/** The call as a visitor's browser makes it. */
function call(method: "GET" | "POST", procedure: string, input: unknown) {
  const url = new URL(
    `http://status.test/api/trpc/lambda/statusPage.${procedure}`,
  );
  const body = JSON.stringify(superjson.serialize(input));
  if (method === "GET") url.searchParams.set("input", body);
  const req = new NextRequest(url, {
    method,
    headers: { "content-type": "application/json" },
    ...(method === "POST" ? { body } : {}),
  });
  return fetchRequestHandler({
    endpoint: "/api/trpc/lambda",
    router: statusPageAppRouter,
    req,
    createContext: () => createInnerTRPCContext({ req, session: null }),
    onError: createTRPCOnError("lambda"),
  });
}

describe("a failed query on a public procedure", () => {
  test.each([
    ...queries.map(([name, input]) => ["GET", name, input] as const),
    ...mutations.map(([name, input]) => ["POST", name, input] as const),
  ])("%s %s answers without it and logs it", async (method, name, input) => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "log").mockImplementation(() => {});

    const res = await call(method, name, input);
    const body = await res.text();

    expect(res.status).toBe(500);
    expect(body).toContain("Internal server error");
    expect(body).not.toContain(SQL);
    expect(body).not.toContain("audit_log");
    expect(body).not.toContain(EMAIL);
    const lines = inspect(logged.mock.calls, { depth: null });
    expect(lines).toContain("SQLITE_BUSY");
    expect(lines).not.toContain(EMAIL);
  });
});
