import { and, db, eq, isNull } from "@openstatus/db";
import { pageSubscriber } from "@openstatus/db/src/schema";
import { SendAnswerLostError } from "@openstatus/subscriptions/email-settings";
import { beforeEach, expect, test, vi } from "vitest";

import { app } from "@/index";
import { subscriptionSpies } from "@/libs/test/doubles/state";

import { PageSubscriberSchema } from "./schema";

const { sendVerification } = subscriptionSpies;

beforeEach(() => {
  sendVerification.mockClear();
});

test("create a page subscription", async () => {
  const res = await app.request("/v1/page_subscriber/1/update", {
    method: "POST",
    headers: {
      "x-openstatus-key": "1",
      "content-type": "application/json",
    },
    body: JSON.stringify({ email: "ping@openstatus.dev" }),
  });

  const result = PageSubscriberSchema.safeParse(await res.json());

  expect(res.status).toBe(200);
  expect(result.success).toBe(true);

  // Cleanup: delete the created page subscriber
  if (result.success) {
    await db
      .delete(pageSubscriber)
      .where(eq(pageSubscriber.id, result.data.id));
  }
});

const email = "verify-mail@openstatus.dev";

/** One request for `email`: its status and the row it left. */
async function subscribe() {
  const mine = eq(pageSubscriber.email, email);
  await db.delete(pageSubscriber).where(mine);
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    const res = await app.request("/v1/page_subscriber/1/update", {
      method: "POST",
      headers: {
        "x-openstatus-key": "1",
        "content-type": "application/json",
      },
      body: JSON.stringify({ email }),
    });
    const row = await db.select().from(pageSubscriber).where(mine).get();
    return { status: res.status, row };
  } finally {
    logged.mockRestore();
    await db.delete(pageSubscriber).where(mine);
  }
}

test("sends the status page form's own verification email", async () => {
  const { status, row } = await subscribe();

  expect(status).toBe(200);
  expect(sendVerification).toHaveBeenCalledTimes(1);
  const [message, link] = sendVerification.mock.calls[0];
  expect(message).toMatchObject({
    id: row?.id,
    email,
    token: row?.token,
    componentIds: [],
    linkTermMs: 7 * 24 * 60 * 60 * 1000,
  });
  expect(message.pageName).toBeTruthy();
  expect(link).toMatch(new RegExp(`^https://[^/]+/verify/${row?.token}$`));
  expect(row?.expiresAt?.getTime()).toBeGreaterThan(Date.now());
});

test.each([
  {
    failure: "is refused",
    status: 200,
    link: "expired",
    fail: () => sendVerification.mockRejectedValueOnce(new Error("refused")),
  },
  {
    failure: "lacks a setting",
    status: 500,
    link: "expired",
    fail: () => vi.stubEnv("EMAIL_STATUS_PAGE_DOMAIN", ""),
  },
  {
    failure: "gets no answer",
    status: 200,
    link: "working",
    fail: () =>
      sendVerification.mockRejectedValueOnce(new SendAnswerLostError()),
  },
])(
  "a verification e-mail that $failure leaves the link $link",
  async ({ status, link, fail }) => {
    fail();
    try {
      const result = await subscribe();

      expect(result.status).toBe(status);
      const endsAt = result.row?.expiresAt?.getTime() ?? Number.NaN;
      expect(endsAt > Date.now()).toBe(link === "working");
    } finally {
      vi.unstubAllEnvs();
    }
  },
);

test("create a scubscriber with invalid email should return a 400", async () => {
  const res = await app.request("/v1/page_subscriber/1/update", {
    method: "POST",
    headers: {
      "x-openstatus-key": "1",
      "content-type": "application/json",
    },
    body: JSON.stringify({ email: "ping" }),
  });

  expect(res.status).toBe(400);
});

test("no auth key should return 401", async () => {
  const res = await app.request("/v1/page_subscriber/1/update", {
    method: "POST",
    headers: {
      "content-type": "application/json",
    },
  });

  expect(res.status).toBe(401);
});

test("re-subscribing after unsubscribe succeeds and does not leave duplicate active rows", async () => {
  const email = "resubscribe-after-unsubscribe@openstatus.dev";

  // Clean any pre-existing rows from a previous run
  await db
    .delete(pageSubscriber)
    .where(and(eq(pageSubscriber.email, email), eq(pageSubscriber.pageId, 1)));

  // 1. Subscribe
  const firstRes = await app.request("/v1/page_subscriber/1/update", {
    method: "POST",
    headers: {
      "x-openstatus-key": "1",
      "content-type": "application/json",
    },
    body: JSON.stringify({ email }),
  });
  expect(firstRes.status).toBe(200);
  const first = PageSubscriberSchema.parse(await firstRes.json());

  // 2. Mark the subscriber as accepted + unsubscribed (simulates the
  // user verifying, then later unsubscribing via one-click).
  await db
    .update(pageSubscriber)
    .set({ acceptedAt: new Date(), unsubscribedAt: new Date() })
    .where(eq(pageSubscriber.id, first.id));

  // 3. Subscribe the same email again — should succeed.
  const secondRes = await app.request("/v1/page_subscriber/1/update", {
    method: "POST",
    headers: {
      "x-openstatus-key": "1",
      "content-type": "application/json",
    },
    body: JSON.stringify({ email }),
  });
  expect(secondRes.status).toBe(200);

  // There must be exactly one ACTIVE row (unsubscribedAt IS NULL) for the email.
  const active = await db
    .select()
    .from(pageSubscriber)
    .where(
      and(
        eq(pageSubscriber.email, email),
        eq(pageSubscriber.pageId, 1),
        isNull(pageSubscriber.unsubscribedAt),
      ),
    )
    .all();
  expect(active.length).toBe(1);

  // Cleanup
  await db
    .delete(pageSubscriber)
    .where(and(eq(pageSubscriber.email, email), eq(pageSubscriber.pageId, 1)));
});

test("subscribing when an active subscription already exists returns 409", async () => {
  const email = "already-active@openstatus.dev";

  await db
    .delete(pageSubscriber)
    .where(and(eq(pageSubscriber.email, email), eq(pageSubscriber.pageId, 1)));

  const firstRes = await app.request("/v1/page_subscriber/1/update", {
    method: "POST",
    headers: {
      "x-openstatus-key": "1",
      "content-type": "application/json",
    },
    body: JSON.stringify({ email }),
  });
  expect(firstRes.status).toBe(200);
  const first = PageSubscriberSchema.parse(await firstRes.json());

  // Second subscribe with an already-active (but pending) entry should conflict.
  const secondRes = await app.request("/v1/page_subscriber/1/update", {
    method: "POST",
    headers: {
      "x-openstatus-key": "1",
      "content-type": "application/json",
    },
    body: JSON.stringify({ email }),
  });
  expect(secondRes.status).toBe(409);

  await db.delete(pageSubscriber).where(eq(pageSubscriber.id, first.id));
});

test("subscribing is case-insensitive on email", async () => {
  const email = "Case.Sensitive@OpenStatus.dev";

  await db
    .delete(pageSubscriber)
    .where(
      and(
        eq(pageSubscriber.email, email.toLowerCase()),
        eq(pageSubscriber.pageId, 1),
      ),
    );

  const firstRes = await app.request("/v1/page_subscriber/1/update", {
    method: "POST",
    headers: {
      "x-openstatus-key": "1",
      "content-type": "application/json",
    },
    body: JSON.stringify({ email }),
  });
  expect(firstRes.status).toBe(200);
  const first = PageSubscriberSchema.parse(await firstRes.json());

  // Same email in different case — should conflict.
  const secondRes = await app.request("/v1/page_subscriber/1/update", {
    method: "POST",
    headers: {
      "x-openstatus-key": "1",
      "content-type": "application/json",
    },
    body: JSON.stringify({ email: email.toUpperCase() }),
  });
  expect(secondRes.status).toBe(409);

  await db.delete(pageSubscriber).where(eq(pageSubscriber.id, first.id));
});
