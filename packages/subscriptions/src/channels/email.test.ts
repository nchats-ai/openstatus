import "../test-preload.ts";
import { EmailClient } from "@openstatus/emails";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  test,
  vi,
  type MockInstance,
} from "vitest";

import { SendAnswerLostError } from "../email-settings";
import type { PageUpdate, Subscription } from "../types";
import {
  pageUpdateEmailFingerprint,
  sendEmailBatchDelivery,
  sendEmailNotifications,
  sendEmailVerification,
  validateEmailConfig,
} from "./email";

// RESEND_API_KEY is set in test-preload.ts so @openstatus/emails
// loads successfully and EmailClient prototype methods can be spied on.

let sendPageSubscriptionMock: MockInstance;
let sendPageUpdateMock: MockInstance;

function makeSub(overrides: Partial<Subscription> = {}): Subscription {
  return {
    id: 1,
    pageId: 1,
    pageName: "Test Page",
    pageSlug: "test",
    channelType: "email",
    email: "user@example.com",
    token: "token-123",
    componentIds: [],
    ...overrides,
  };
}

function makeUpdate(overrides: Partial<PageUpdate> = {}): PageUpdate {
  return {
    id: 1,
    pageId: 1,
    title: "Test Incident",
    status: "investigating",
    message: "We are investigating.",
    pageComponentIds: [],
    pageComponents: [],
    date: new Date().toISOString(),
    ...overrides,
  };
}

beforeEach(() => {
  sendPageSubscriptionMock = vi
    .spyOn(EmailClient.prototype, "sendPageSubscription")
    .mockImplementation(() => Promise.resolve("sent"));
  sendPageUpdateMock = vi
    .spyOn(EmailClient.prototype, "sendPageUpdate")
    .mockImplementation(() => Promise.resolve(undefined));
});

afterEach(() => {
  sendPageSubscriptionMock.mockRestore();
  sendPageUpdateMock.mockRestore();
});

// ─── validateEmailConfig ──────────────────────────────────────────────────────

describe("validateEmailConfig", () => {
  test("returns valid for a valid email address", async () => {
    const result = await validateEmailConfig("user@example.com");
    expect(result.valid).toBe(true);
  });

  test("returns invalid for a plain string without @", async () => {
    const result = await validateEmailConfig("not-an-email");
    expect(result.valid).toBe(false);
    expect(result.error).toBeDefined();
  });

  test("returns invalid for non-string input", async () => {
    const result = await validateEmailConfig(42);
    expect(result.valid).toBe(false);
  });

  test("returns invalid for null", async () => {
    const result = await validateEmailConfig(null);
    expect(result.valid).toBe(false);
  });
});

// ─── sendEmailVerification ────────────────────────────────────────────────────

describe("sendEmailVerification", () => {
  test("throws when subscription has no email", async () => {
    const sub = makeSub({ email: undefined });
    await expect(
      sendEmailVerification(sub, "https://example.com/verify/token"),
    ).rejects.toThrow("Email is required");
  });

  test("throws when subscription has no token", async () => {
    const sub = makeSub({ token: undefined });
    await expect(
      sendEmailVerification(sub, "https://example.com/verify/token"),
    ).rejects.toThrow("Token is required");
  });

  test("calls sendPageSubscription with the correct arguments", async () => {
    const sub = makeSub({
      email: "user@example.com",
      pageName: "My Page",
      customDomain: "status.acme.com/en",
    });
    await sendEmailVerification(sub, "https://example.com/verify/abc");

    expect(sendPageSubscriptionMock).toHaveBeenCalledTimes(1);
    const [args] = sendPageSubscriptionMock.mock.calls[0];
    expect(args.to).toBe("user@example.com");
    expect(args.link).toBe("https://example.com/verify/abc");
    expect(args.page).toBe("My Page");
    // what the one-click unsubscribe address is built from
    expect(args.token).toBe("token-123");
    expect(args.pageSlug).toBe("test");
    expect(args.customDomain).toBe("status.acme.com/en");
  });

  test("a refused e-mail and a lost answer fail in their own ways", async () => {
    const send = () => sendEmailVerification(makeSub(), "https://a.test/v");

    sendPageSubscriptionMock.mockResolvedValueOnce("refused");
    await expect(send()).rejects.not.toBeInstanceOf(SendAnswerLostError);
    sendPageSubscriptionMock.mockResolvedValueOnce("lost");
    await expect(send()).rejects.toBeInstanceOf(SendAnswerLostError);
  });

  test("keys a message by what it says, at any time, without its token", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2030-01-01T23:59:50Z"));
    await sendEmailVerification(
      makeSub({ linkTermMs: 3_600_000 }),
      "https://example.com/verify/abc",
    );
    const [args] = sendPageSubscriptionMock.mock.calls[0];
    expect(args.linkTermMs).toBe(3_600_000);

    const message = { html: "<a>/verify/token-123</a>" };
    const first = args.idempotencyKey(message);
    expect(first).toMatch(/^page-subscription:1:/);
    expect(first).not.toContain("token-123");
    vi.setSystemTime(new Date("2030-01-02T00:00:10Z"));
    expect(args.idempotencyKey({ ...message })).toBe(first);
    expect(args.idempotencyKey({ html: "<a>/verify/other</a>" })).not.toBe(
      first,
    );
    vi.useRealTimers();
  });

  test("passes the chosen services' names", async () => {
    await sendEmailVerification(
      makeSub({ componentNames: ["Web app", "API"] }),
      "https://example.com/verify/abc",
    );

    expect(sendPageSubscriptionMock.mock.calls[0]?.[0].components).toEqual([
      "Web app",
      "API",
    ]);
  });
});

// ─── sendEmailNotifications ───────────────────────────────────────────────────

describe("sendEmailNotifications", () => {
  test("does nothing for an empty subscriptions array", async () => {
    await sendEmailNotifications([], makeUpdate());
    expect(sendPageUpdateMock).toHaveBeenCalledTimes(0);
  });

  test("filters out subscriptions without an email address", async () => {
    const sub = makeSub({ email: undefined });
    await sendEmailNotifications([sub], makeUpdate());
    expect(sendPageUpdateMock).toHaveBeenCalledTimes(0);
  });

  test("calls sendPageUpdate once with all valid subscribers", async () => {
    const sub1 = makeSub({ email: "a@example.com", token: "token-a" });
    const sub2 = makeSub({ email: "b@example.com", token: "token-b" });
    const update = makeUpdate({ title: "Outage", status: "resolved" });

    await sendEmailNotifications([sub1, sub2], update);

    expect(sendPageUpdateMock).toHaveBeenCalledTimes(1);
    const [args] = sendPageUpdateMock.mock.calls[0];
    expect(args.subscribers).toHaveLength(2);
    expect(args.subscribers[0].email).toBe("a@example.com");
    expect(args.subscribers[1].email).toBe("b@example.com");
    expect(args.reportTitle).toBe("Outage");
    expect(args.status).toBe("resolved");
  });

  test("passes page components to sendPageUpdate", async () => {
    const sub = makeSub({ email: "user@example.com" });
    const update = makeUpdate({ pageComponents: ["API", "Database"] });

    await sendEmailNotifications([sub], update);

    const [args] = sendPageUpdateMock.mock.calls[0];
    expect(args.pageComponents).toEqual(["API", "Database"]);
  });

  test("derives the idempotency key from the status-report update id", async () => {
    const sub = makeSub();
    await sendEmailNotifications([sub], makeUpdate({ updateId: 77 }));

    const [args] = sendPageUpdateMock.mock.calls[0];
    expect(args.idempotencyKey).toMatch(/^status-report-update:77:[0-9a-z]+$/);
  });

  test("falls back to a page-update key when there is no update id", async () => {
    const sub = makeSub();
    await sendEmailNotifications(
      [sub],
      makeUpdate({ id: 17, updateId: undefined, status: "maintenance" }),
    );

    const [args] = sendPageUpdateMock.mock.calls[0];
    expect(args.idempotencyKey).toMatch(
      /^page-update:17:maintenance:[0-9a-z]+$/,
    );
  });

  test("keeps the same key for an identical re-dispatch", async () => {
    const update = makeUpdate({ updateId: 77, date: "2026-07-16T11:00:00Z" });
    await sendEmailNotifications([makeSub()], update);
    await sendEmailNotifications([makeSub()], update);

    const keys = sendPageUpdateMock.mock.calls.map((c) => c[0].idempotencyKey);
    expect(keys[0]).toBe(keys[1]);
  });

  test("changes the key when the subscriber list changes", async () => {
    const update = makeUpdate({ updateId: 77, date: "2026-07-16T11:00:00Z" });
    await sendEmailNotifications([makeSub()], update);
    await sendEmailNotifications(
      [makeSub(), makeSub({ id: 2, email: "b@example.com", token: "token-b" })],
      update,
    );

    const keys = sendPageUpdateMock.mock.calls.map((c) => c[0].idempotencyKey);
    expect(keys[0]).not.toBe(keys[1]);
  });

  test("passes the maintenance window alongside the update date", async () => {
    await sendEmailNotifications(
      [makeSub()],
      makeUpdate({
        updateId: 77,
        status: "maintenance",
        date: "2026-07-16T11:00:00Z",
        startsAt: "2026-07-20T10:00:00Z",
        endsAt: "2026-07-20T11:00:00Z",
      }),
    );

    const [args] = sendPageUpdateMock.mock.calls[0];
    expect(args.date).toBe("2026-07-16T11:00:00Z");
    expect(args.startsAt).toBe("2026-07-20T10:00:00Z");
    expect(args.endsAt).toBe("2026-07-20T11:00:00Z");
  });

  test("changes the key when the maintenance window changes", async () => {
    const base = {
      updateId: 77,
      status: "maintenance" as const,
      date: "2026-07-16T11:00:00Z",
      startsAt: "2026-07-20T10:00:00Z",
    };
    await sendEmailNotifications(
      [makeSub()],
      makeUpdate({ ...base, endsAt: "2026-07-20T11:00:00Z" }),
    );
    await sendEmailNotifications(
      [makeSub()],
      makeUpdate({ ...base, endsAt: "2026-07-20T12:00:00Z" }),
    );

    const keys = sendPageUpdateMock.mock.calls.map((c) => c[0].idempotencyKey);
    expect(keys[0]).not.toBe(keys[1]);
  });

  test("changes the key when the update content changes", async () => {
    const date = "2026-07-16T11:00:00Z";
    await sendEmailNotifications(
      [makeSub()],
      makeUpdate({ updateId: 77, date, message: "We are investigating." }),
    );
    await sendEmailNotifications(
      [makeSub()],
      makeUpdate({ updateId: 77, date, message: "Root cause identified." }),
    );

    const keys = sendPageUpdateMock.mock.calls.map((c) => c[0].idempotencyKey);
    expect(keys[0]).not.toBe(keys[1]);
  });
});

describe("page language", () => {
  const update = {
    id: 1,
    pageId: 1,
    title: "Outage",
    status: "investigating" as const,
    message: "Looking.",
    pageComponentIds: [],
    pageComponents: [],
    date: "2026-04-21T09:59:58Z",
  };

  test("goes with the confirmation and with a delivery batch", async () => {
    const sendBatchMock = vi
      .spyOn(EmailClient.prototype, "sendPageUpdateBatch")
      .mockResolvedValue({ ok: true });
    const sub = makeSub({ pageLocale: "pt" });

    await sendEmailVerification(sub, "https://example.com/verify/abc");
    await sendEmailBatchDelivery({
      subscriptions: [sub],
      pageUpdate: update,
      idempotencyKey: "key",
    });

    expect(sendPageSubscriptionMock.mock.calls[0]?.[0].locale).toBe("pt");
    expect(sendBatchMock.mock.calls[0]?.[0].locale).toBe("pt");
    sendBatchMock.mockRestore();
  });

  test("keys a translated batch apart, and English as before", () => {
    const plain = pageUpdateEmailFingerprint([makeSub()], update);
    expect(
      pageUpdateEmailFingerprint([makeSub({ pageLocale: "en" })], update),
    ).toBe(plain);
    expect(
      pageUpdateEmailFingerprint([makeSub({ pageLocale: "pt" })], update),
    ).not.toBe(plain);
  });
});
