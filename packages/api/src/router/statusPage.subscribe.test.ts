import { inspect } from "node:util";

import { db, eq } from "@openstatus/db";
import { page, pageSubscriber } from "@openstatus/db/src/schema";
import {
  createPage,
  createPageComponent,
  createTestWorkspace,
} from "@openstatus/db/src/test/factories";
import { EmailClient } from "@openstatus/emails";
import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import type * as NextServer from "next/server.js";
import { NextRequest } from "next/server.js";
import superjson from "superjson";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  test,
  vi,
} from "vitest";

import { refusalReason } from "../lib/refusal";
import { appRouter } from "../root";
import { statusPageAppRouter } from "../status-page";
import { createInnerTRPCContext } from "../trpc";

// What a request leaves for after its answer, run here when a test says so.
const followUps = vi.hoisted((): (() => unknown)[] => []);
vi.mock("next/server.js", async (importOriginal) => ({
  ...(await importOriginal<typeof NextServer>()),
  after: (task: () => unknown) => {
    followUps.push(task);
  },
}));

async function runFollowUps() {
  await Promise.all(followUps.splice(0).map((task) => task()));
}

let workspaceId: number;
let pageId: number;
let slug: string;

// No external email I/O in tests: capture outgoing requests instead.
const realFetch = globalThis.fetch;
const sent: { url: string; body: string; key: string | null; at: number }[] =
  [];

const mailsTo = (email: string) =>
  sent.filter((request) => request.body.includes(email));

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/** What reaches the mailbox: the provider keeps a message's key for a day. */
function deliveredTo(email: string) {
  const takenAt = new Map<string | null, number>();
  return mailsTo(email).filter(({ key, at }) => {
    if (at - (takenAt.get(key) ?? Number.NEGATIVE_INFINITY) < DAY_MS) {
      return false;
    }
    takenAt.set(key, at);
    return true;
  });
}

function caller() {
  return appRouter.createCaller(
    createInnerTRPCContext({
      req: new NextRequest("http://rsc.internal"),
      session: null,
    }),
  );
}

beforeAll(async () => {
  globalThis.fetch = (input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    sent.push({
      url,
      body: String(init?.body ?? ""),
      key: new Headers(init?.headers).get("idempotency-key"),
      at: Date.now(),
    });
    return Promise.resolve(
      new Response(JSON.stringify({ id: "email_test" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
  };
  const fixture = await createTestWorkspace();
  workspaceId = fixture.workspace.id;
  const _page = await createPage(workspaceId);
  pageId = _page.id;
  slug = _page.slug;
});

afterAll(async () => {
  globalThis.fetch = realFetch;
  await db.delete(pageSubscriber).where(eq(pageSubscriber.pageId, pageId));
  await db.delete(page).where(eq(page.workspaceId, workspaceId));
});

describe("statusPage.subscribe", () => {
  test("never returns the verification token to the caller", async () => {
    const result = await caller().statusPage.subscribe({
      slug,
      email: "someone-else@example.com",
      subscribeComponents: false,
      pageComponents: [],
    });

    // neither the token nor the subscriber's sequential id
    expect(result).toEqual({ success: true });
    await runFollowUps();

    const row = await db.query.pageSubscriber.findFirst({
      where: eq(pageSubscriber.email, "someone-else@example.com"),
    });
    expect(row?.token).toBeTruthy();
    expect(row?.acceptedAt).toBeNull();
    expect(JSON.stringify(result)).not.toContain(row?.token ?? "");

    // The verification link went to the subscriber's mailbox instead.
    const email = sent.find((r) => r.body.includes("someone-else@example.com"));
    expect(email?.body).toContain(`/verify/${row?.token}`);
  });

  test("the public token-based verification email endpoint is gone", () => {
    expect(
      Object.keys(appRouter._def.procedures).filter((p) =>
        p.startsWith("emailRouter."),
      ),
    ).not.toContain("emailRouter.sendPageSubscriptionVerification");
  });
});

const reasonOf = (call: Promise<unknown>) =>
  call.then(
    () => null,
    (error: { cause?: unknown }) => refusalReason(error.cause),
  );

async function subscribed(email: string) {
  await caller().statusPage.subscribe({
    slug,
    email,
    subscribeComponents: false,
    pageComponents: [],
  });
  await runFollowUps();
  const row = await db.query.pageSubscriber.findFirst({
    where: eq(pageSubscriber.email, email),
  });
  return { id: row?.id ?? -1, token: row?.token ?? "" };
}

describe("choosing some services and none of them", () => {
  test("subscribe refuses it and creates nothing", async () => {
    const email = "none-chosen@example.com";

    await expect(
      caller().statusPage.subscribe({
        slug,
        email,
        subscribeComponents: true,
        pageComponents: [],
      }),
    ).rejects.toThrow("Choose at least one service");

    const row = await db.query.pageSubscriber.findFirst({
      where: eq(pageSubscriber.email, email),
    });
    expect(row).toBeUndefined();
  });

  test("updateSubscription refuses it", async () => {
    const { token } = await subscribed("keeps-scope@example.com");
    await caller().statusPage.verifyEmail({ slug, token });

    await expect(
      caller().statusPage.updateSubscription({
        slug,
        token,
        subscribeComponents: true,
        pageComponents: [],
      }),
    ).rejects.toThrow("Choose at least one service");
  });
});

describe("refusals a public page words itself", () => {
  test("an expired confirmation link", async () => {
    const { id, token } = await subscribed("late@example.com");
    await db
      .update(pageSubscriber)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(pageSubscriber.id, id));

    expect(
      await reasonOf(caller().statusPage.verifyEmail({ slug, token })),
    ).toBe("link-expired");
  });

  test("a token nothing resolves", async () => {
    const token = crypto.randomUUID();

    expect(
      await reasonOf(caller().statusPage.verifyEmail({ slug, token })),
    ).toBe("not-found");
    expect(
      await reasonOf(
        caller().statusPage.getSubscriptionByToken({ slug, token }),
      ),
    ).toBe("not-found");
  });
});

/** What a stranger gets back from the handler the status page mounts. */
async function post(email: string, pageComponents: number[] = []) {
  const req = new NextRequest(
    "http://status.test/api/trpc/lambda/statusPage.subscribe",
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: superjson.stringify({
        slug,
        email,
        subscribeComponents: pageComponents.length > 0,
        pageComponents,
      }),
    },
  );
  const response = await fetchRequestHandler({
    endpoint: "/api/trpc/lambda",
    router: statusPageAppRouter,
    req,
    createContext: () => createInnerTRPCContext({ req, session: null }),
  });
  return { status: response.status, body: await response.json() };
}

const rowOf = (email: string) =>
  db.query.pageSubscriber.findFirst({
    where: eq(pageSubscriber.email, email),
    with: { components: true },
  });

describe("a sign-up does not say whether the address is known", () => {
  const pending = "waiting@example.com";
  const confirmed = "confirmed@example.com";
  const success = {
    status: 200,
    body: { result: { data: { json: { success: true } } } },
  };
  let services: number[];

  beforeAll(async () => {
    const first = await createPageComponent(workspaceId, pageId);
    const second = await createPageComponent(workspaceId, pageId, {
      order: 1,
    });
    services = [first.id, second.id];

    await post(pending, [first.id]);
    await post(confirmed, [first.id]);
    await runFollowUps();
    const row = await rowOf(confirmed);
    await caller().statusPage.verifyEmail({ slug, token: row?.token ?? "" });
    followUps.length = 0;
  });

  test("new, pending and subscribed get the same status and body", async () => {
    expect(await post("fresh@example.com")).toEqual(success);
    expect(await post(pending)).toEqual(success);
    expect(await post(confirmed)).toEqual(success);
    await runFollowUps();
  });

  test("a service the page lacks is refused the same way for each", async () => {
    const answers = [];
    for (const email of ["unseen@example.com", pending, confirmed]) {
      const { status, body } = await post(email, [2_147_483_647]);
      const { message, data } = body.error.json;
      answers.push({ status, message, code: data.code });
    }

    expect(answers[0]?.status).toBe(400);
    expect(answers[1]).toEqual(answers[0]);
    expect(answers[2]).toEqual(answers[0]);
  });

  test("a stranger changes no existing sign-up and mails nobody", async () => {
    const before = [await rowOf(pending), await rowOf(confirmed)];
    const mails = sent.length;

    await post(pending, [services[1] ?? 0]);
    await post(confirmed, [services[1] ?? 0]);
    await runFollowUps();

    expect([await rowOf(pending), await rowOf(confirmed)]).toEqual(before);
    expect(sent.length).toBe(mails);
  });

  test("the e-mail is sent after the answer", async () => {
    const email = "later@example.com";

    await post(email);
    expect(mailsTo(email)).toHaveLength(0);

    await runFollowUps();
    expect(mailsTo(email)).toHaveLength(1);
  });

  test("an expired link gets a new e-mail", async () => {
    const email = "lapsed@example.com";
    await post(email);
    await runFollowUps();
    await db
      .update(pageSubscriber)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(pageSubscriber.email, email));

    expect(await post(email)).toEqual(success);
    await runFollowUps();

    expect(mailsTo(email)).toHaveLength(2);
  });

  const refused = (statusCode: number, name: string, message = "no") =>
    new Response(JSON.stringify({ name, statusCode, message }), {
      status: statusCode,
    });

  /** The provider turns the send down, quoting the address. */
  function refusedSend(email: string) {
    const deliver = globalThis.fetch;
    globalThis.fetch = () =>
      Promise.resolve(
        refused(422, "validation_error", `Cannot send to ${email}`),
      );
    return () => {
      globalThis.fetch = deliver;
    };
  }

  function throwingSend() {
    const sdk: EmailClient["client"]["emails"] = Object.getPrototypeOf(
      new EmailClient({ apiKey: "re_test_123" }).client.emails,
    );
    const send = vi
      .spyOn(sdk, "send")
      .mockRejectedValue(new Error("connection reset"));
    return () => send.mockRestore();
  }

  function missingSetting() {
    vi.stubEnv("EMAIL_STATUS_PAGE_DOMAIN", "");
    return () => vi.unstubAllEnvs();
  }

  /** One sign-up whose e-mail fails; returns what it logged. */
  async function signUpUnsent(
    email: string,
    fail: typeof refusedSend,
    pageComponents: number[] = [],
  ) {
    const logs = [
      vi.spyOn(console, "error").mockImplementation(() => {}),
      vi.spyOn(console, "warn").mockImplementation(() => {}),
    ];
    const restore = fail(email);
    try {
      expect(await post(email, pageComponents)).toEqual(success);
      await runFollowUps();
      return inspect(logs.flatMap((log) => log.mock.calls));
    } finally {
      restore();
      for (const log of logs) log.mockRestore();
    }
  }

  test.each([
    ["is refused", "refused", refusedSend, "Error sending page subscription"],
    ["throws", "thrown", throwingSend, "connection reset"],
    ["lacks a setting", "unset", missingSetting, "EMAIL_STATUS_PAGE_DOMAIN"],
  ])(
    "a send that %s is logged and the next sign-up sends again",
    async (_, name, fail, reason) => {
      const email = `retry-${name}@example.com`;

      const logged = await signUpUnsent(email, fail);
      expect(logged).toContain(reason);
      expect(logged).not.toContain(email);

      expect(await post(email)).toEqual(success);
      await runFollowUps();
      expect(mailsTo(email)).toHaveLength(1);
    },
  );

  test("a link that was not sent is refused as expired", async () => {
    const email = "unsent@example.com";
    await signUpUnsent(email, refusedSend);
    const row = await rowOf(email);

    expect(
      await reasonOf(
        caller().statusPage.verifyEmail({ slug, token: row?.token ?? "" }),
      ),
    ).toBe("link-expired");
  });

  type Answer = (deliver: () => Promise<Response>) => Promise<Response>;

  /** Turned down: the message is not taken. */
  const refusal =
    (statusCode: number, name: string): Answer =>
    () =>
      Promise.resolve(refused(statusCode, name));
  /** The provider takes the message, and its answer never arrives. */
  const lost: Answer = async (deliver) => {
    await deliver();
    throw new TypeError("fetch failed");
  };
  /** The message never gets there. */
  const unreached: Answer = () => Promise.reject(new TypeError("fetch failed"));
  /** The provider takes the message and then fails. */
  const serverError =
    (status: number): Answer =>
    async (deliver) => {
      await deliver();
      return new Response("<html>", { status });
    };
  const inProgress = refusal(409, "concurrent_idempotent_requests");
  const tooMany = refusal(429, "rate_limit_exceeded");
  const taken: Answer = (deliver) => deliver();

  /** The answers to one request's tries, in turn; the last one stays. */
  const answering =
    (...answers: Answer[]) =>
    (_email: string) => {
      const real = globalThis.fetch;
      const left = [...answers];
      globalThis.fetch = (input, init) => {
        const answer = (left.length > 1 ? left.shift() : left[0]) ?? taken;
        return answer(() => real(input, init));
      };
      return () => {
        globalThis.fetch = real;
      };
    };
  const lostAnswer = answering(lost);

  const MINUTE_IN_DAYS = 1 / (24 * 60);
  const MINUTE_IN_HOURS = 1 / 60;

  afterEach(() => {
    vi.useRealTimers();
  });

  /** Moves the clock the resend limit and the provider's day are read from. */
  const hoursPass = (hours: number) =>
    vi.setSystemTime(Date.now() + hours * HOUR_MS);

  /** Makes the address's first request `days` old. */
  const askedDaysAgo = (email: string, days: number) =>
    db
      .update(pageSubscriber)
      .set({ createdAt: new Date(Date.now() - days * DAY_MS) })
      .where(eq(pageSubscriber.email, email));

  /** Makes the row's link one that was sent `hours` ago and lasts 7 days. */
  const sentHoursAgo = (email: string, hours: number) =>
    db
      .update(pageSubscriber)
      .set({ expiresAt: new Date(Date.now() + (7 * 24 - hours) * HOUR_MS) })
      .where(eq(pageSubscriber.email, email));

  async function signUp(email: string, pageComponents: number[] = []) {
    expect(await post(email, pageComponents)).toEqual(success);
    await runFollowUps();
  }

  test("asking again within a day sends nothing", async () => {
    const email = "within-a-day@example.com";
    await signUp(email, [services[0] ?? 0]);
    await sentHoursAgo(email, 23);
    const before = await rowOf(email);

    await signUp(email, [services[1] ?? 0]);

    expect(mailsTo(email)).toHaveLength(1);
    expect(await rowOf(email)).toEqual(before);
  });

  test("asking again after a day sends the same link, once a day", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const email = "after-a-day@example.com";
    await signUp(email);
    const token = (await rowOf(email))?.token ?? "";
    hoursPass(25);

    await signUp(email);
    await signUp(email);

    expect(mailsTo(email)).toHaveLength(2);
    expect(mailsTo(email)[1]?.body).toContain(`/verify/${token}`);
    expect(deliveredTo(email)).toHaveLength(2);
    const [first, second] = mailsTo(email).map((mail) => mail.key);
    expect(first).toBeTruthy();
    expect(second).toBe(first);
    expect(second).not.toContain(token);
    expect((await rowOf(email))?.token).toBe(token);
    expect((await rowOf(email))?.expiresAt?.getTime()).toBeGreaterThan(
      Date.now() + (7 * 24 - 1) * HOUR_MS,
    );

    hoursPass(25);
    await signUp(email);

    expect(deliveredTo(email)).toHaveLength(3);
  });

  test("no resend is asked for while the provider would drop it", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const email = "just-a-day@example.com";
    await post(email);
    hoursPass(MINUTE_IN_HOURS);
    await runFollowUps();
    hoursPass(24 - MINUTE_IN_HOURS / 2);

    await signUp(email);
    expect(mailsTo(email)).toHaveLength(1);

    hoursPass(10 * MINUTE_IN_HOURS);
    await signUp(email);
    expect(deliveredTo(email)).toHaveLength(2);
  });

  test("a second try past midnight is not delivered twice", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const midnight = Math.ceil(Date.now() / DAY_MS) * DAY_MS;
    vi.setSystemTime(midnight - 10_000);
    const email = "midnight@example.com";
    const lostAtMidnight: Answer = (deliver) =>
      lost(deliver).finally(() => vi.setSystemTime(midnight + 10_000));

    await signUpUnsent(email, answering(lostAtMidnight, taken));

    expect(mailsTo(email)).toHaveLength(2);
    expect(deliveredTo(email)).toHaveLength(1);
  });

  test("more services after a day replace the earlier link", async () => {
    const email = "widened@example.com";
    await signUp(email, [services[0] ?? 0]);
    const earlier = (await rowOf(email))?.token ?? "";
    await sentHoursAgo(email, 25);

    await signUp(email, [services[1] ?? 0]);

    const row = await rowOf(email);
    expect(
      row?.components.map((c) => c.pageComponentId).sort((a, b) => a - b),
    ).toEqual([...services].sort((a, b) => a - b));
    expect(row?.token).not.toBe(earlier);
    expect(mailsTo(email)[1]?.body).toContain(`/verify/${row?.token}`);
    expect(
      await reasonOf(caller().statusPage.verifyEmail({ slug, token: earlier })),
    ).toBe("not-found");
  });

  test("a confirmed address gets nothing after a day either", async () => {
    const email = "confirmed-long-ago@example.com";
    await signUp(email, [services[0] ?? 0]);
    const token = (await rowOf(email))?.token ?? "";
    await caller().statusPage.verifyEmail({ slug, token });
    followUps.length = 0;
    await sentHoursAgo(email, 25);
    await askedDaysAgo(email, 31);
    const before = await rowOf(email);

    await signUp(email, [services[1] ?? 0]);

    expect(mailsTo(email)).toHaveLength(1);
    expect(await rowOf(email)).toEqual(before);
    expect(
      await reasonOf(caller().statusPage.verifyEmail({ slug, token })),
    ).toBeNull();
  });

  test("a link sent on day 29 says 1 day", async () => {
    const email = "day-29@example.com";
    await signUp(email);
    await sentHoursAgo(email, 25);
    await askedDaysAgo(email, 29 - MINUTE_IN_DAYS);

    await signUp(email);

    expect(mailsTo(email)[1]?.body).toContain("The link is valid for 1 day.");
    expect(mailsTo(email)[1]?.body).not.toContain("7 days");
  });

  test.each([
    ["before", "day-30-before@example.com", 30 - MINUTE_IN_DAYS, null],
    ["after", "day-30-after@example.com", 30 + MINUTE_IN_DAYS, "link-expired"],
  ])(
    "a link with days of its own left, confirmed just %s day 30",
    async (_, email, age, refusal) => {
      await signUp(email);
      await askedDaysAgo(email, age);
      const row = await rowOf(email);
      expect(row?.expiresAt?.getTime()).toBeGreaterThan(Date.now() + DAY_MS);

      expect(
        await reasonOf(
          caller().statusPage.verifyEmail({ slug, token: row?.token ?? "" }),
        ),
      ).toBe(refusal);
    },
  );

  test.each([
    ["other services", "anew-other@example.com", [0], [1]],
    ["fewer than the whole page", "anew-fewer@example.com", [], [1]],
    ["the same services", "anew-same@example.com", [0], [0]],
  ])(
    "asking after day 30 for %s starts anew",
    async (_, email, earlier, asked) => {
      await signUp(email, ids(earlier));
      await sentHoursAgo(email, 25);
      await askedDaysAgo(email, 31);
      const old = await rowOf(email);

      await signUp(email, ids(asked));

      const row = await rowOf(email);
      expect(row?.createdAt?.getTime()).toBeGreaterThan(Date.now() - HOUR_MS);
      expect(row?.token).not.toBe(old?.token);
      expect(row?.components.map((c) => c.pageComponentId)).toEqual(ids(asked));
      expect(mailsTo(email)).toHaveLength(2);
      expect(mailsTo(email)[1]?.body).toContain(`/verify/${row?.token}`);
      expect(mailsTo(email)[1]?.body).toContain(
        "The link is valid for 7 days.",
      );
      expect(
        await reasonOf(
          caller().statusPage.verifyEmail({ slug, token: old?.token ?? "" }),
        ),
      ).toBe("not-found");
      expect(
        await reasonOf(
          caller().statusPage.verifyEmail({ slug, token: row?.token ?? "" }),
        ),
      ).toBeNull();
    },
  );

  test("the day limit holds across day 30", async () => {
    const email = "day-30-limit@example.com";
    await signUp(email);
    await sentHoursAgo(email, 2);
    await askedDaysAgo(email, 30 + MINUTE_IN_DAYS);
    const before = await rowOf(email);

    await signUp(email);

    expect(mailsTo(email)).toHaveLength(1);
    expect(await rowOf(email)).toEqual(before);

    await sentHoursAgo(email, 25);
    await signUp(email);

    expect(mailsTo(email)).toHaveLength(2);
    expect((await rowOf(email))?.token).not.toBe(before?.token);
  });

  const ids = (indexes: number[]) => indexes.map((i) => services[i] ?? 0);

  /** The row's services, as places in `services`. */
  const scopeOf = (row: Awaited<ReturnType<typeof rowOf>>) =>
    row?.components.map((c) => services.indexOf(c.pageComponentId)).sort();

  const linkOf = (row: Awaited<ReturnType<typeof rowOf>>) => ({
    token: row?.token,
    expiresAt: row?.expiresAt,
    scope: scopeOf(row),
  });

  const confirming = (token: string | null | undefined) =>
    reasonOf(caller().statusPage.verifyEmail({ slug, token: token ?? "" }));

  /** An unconfirmed sign-up for the first service, asked for `days` ago. */
  async function askedBefore(email: string, days: number) {
    vi.useFakeTimers({ toFake: ["Date"] });
    await signUp(email, ids([0]));
    hoursPass(days * 24 + 1);
    return rowOf(email);
  }

  describe("a refused e-mail", () => {
    test("for more services leaves the earlier link and its services", async () => {
      const email = "refused-more@example.com";
      const delivered = await askedBefore(email, 1);

      await signUpUnsent(email, refusedSend, ids([1]));

      expect(linkOf(await rowOf(email))).toEqual(linkOf(delivered));
      expect(await confirming(delivered?.token)).toBeNull();
      expect(scopeOf(await rowOf(email))).toEqual([0]);
    });

    test("for more services is followed by one that is sent", async () => {
      const email = "refused-more-again@example.com";
      const delivered = await askedBefore(email, 1);
      await signUpUnsent(email, refusedSend, ids([1]));

      await signUp(email, ids([1]));

      const row = await rowOf(email);
      expect(deliveredTo(email)).toHaveLength(2);
      expect(row?.token).not.toBe(delivered?.token);
      expect(scopeOf(row)).toEqual([0, 1]);
      expect(await confirming(row?.token)).toBeNull();
    });

    test("for the same services leaves the earlier link", async () => {
      const email = "refused-same@example.com";
      const delivered = await askedBefore(email, 1);

      await signUpUnsent(email, refusedSend, ids([0]));
      expect(linkOf(await rowOf(email))).toEqual(linkOf(delivered));

      await signUp(email, ids([0]));
      expect(deliveredTo(email)).toHaveLength(2);
      expect(await confirming(delivered?.token)).toBeNull();
    });

    test.each([
      ["of a new sign-up", "refused-new@example.com", false],
      ["of one started anew", "refused-anew@example.com", true],
    ])("%s expires its link, and the next is sent", async (_, email, anew) => {
      const earlier = anew ? await askedBefore(email, 31) : undefined;

      await signUpUnsent(email, refusedSend, ids([1]));

      const row = await rowOf(email);
      expect(row?.token).not.toBe(earlier?.token);
      expect(scopeOf(row)).toEqual([1]);
      expect(await confirming(row?.token)).toBe("link-expired");
      const mails = deliveredTo(email).length;
      await signUp(email, ids([1]));
      expect(deliveredTo(email)).toHaveLength(mails + 1);
      expect(await confirming(row?.token)).toBeNull();
    });
  });

  describe("an e-mail whose answer is lost", () => {
    const cases = [
      ["a new sign-up", "new", null, [0], [0]],
      ["the same services", "same", 1, [0], [0]],
      ["more services", "more", 1, [1], [0, 1]],
      ["a sign-up started anew", "anew", 31, [1], [1]],
    ] as const;

    test.each(cases)(
      "for %s has a working link, and asking the same again repeats it",
      async (_, name, days, asked, scope) => {
        const email = `lost-${name}@example.com`;
        if (days) await askedBefore(email, days);
        const mails = deliveredTo(email).length;

        await signUpUnsent(email, lostAnswer, ids([...asked]));

        const row = await rowOf(email);
        const [first, second] = mailsTo(email).slice(-2);
        expect(first?.body).toContain(`/verify/${row?.token}`);
        expect(first?.key).toMatch(/^page-subscription:\d+:[0-9a-z]+$/);
        expect(second?.key).toBe(first?.key);
        expect(second?.body).toBe(first?.body);
        expect(scopeOf(row)).toEqual(scope);
        expect(row?.expiresAt?.getTime()).toBeGreaterThan(
          Date.now() + 5 * DAY_MS,
        );
        const tries = mailsTo(email).length;

        await signUp(email, ids([...asked]));

        expect(mailsTo(email)).toHaveLength(tries + 1);
        expect(mailsTo(email).at(-1)?.key).toBe(first?.key);
        expect(mailsTo(email).at(-1)?.body).toBe(first?.body);
        expect(deliveredTo(email)).toHaveLength(mails + 1);
        expect(await confirming(row?.token)).toBeNull();
        expect(scopeOf(await rowOf(email))).toEqual(scope);
      },
    );

    const twice = {
      lost,
      "a 500": serverError(500),
      "a 502": serverError(502),
    };

    test.each(
      (Object.keys(twice) as (keyof typeof twice)[]).flatMap((answer) =>
        cases.map((row) => [answer, ...row] as const),
      ),
    )(
      "(%s) for %s confirms by the link that arrived",
      async (answer, _, name, days, asked, scope) => {
        const email = `${answer.replace(" ", "-")}-confirms-${name}@example.com`;
        if (days) await askedBefore(email, days);

        await signUpUnsent(email, answering(twice[answer]), ids([...asked]));

        const token = (await rowOf(email))?.token;
        expect(mailsTo(email).at(-1)?.body).toContain(`/verify/${token}`);
        expect(await confirming(token)).toBeNull();
        expect(scopeOf(await rowOf(email))).toEqual(scope);
      },
    );

    test("may be followed by one for other services the same day", async () => {
      vi.useFakeTimers({ toFake: ["Date"] });
      const email = "lost-then-more@example.com";
      await signUpUnsent(email, lostAnswer, ids([0]));
      hoursPass(2);

      await signUp(email, ids([1]));

      const row = await rowOf(email);
      expect(deliveredTo(email)).toHaveLength(2);
      expect(scopeOf(row)).toEqual([0, 1]);
      expect(await confirming(row?.token)).toBeNull();
    });
  });

  describe("a second try", () => {
    test.each([
      ["a 502, then taken", serverError(502), taken],
      ["a 500, then taken", serverError(500), taken],
      ["lost, then taken", lost, taken],
      ["not reached, then taken", unreached, taken],
      ["lost, then still in progress", lost, inProgress],
    ])("%s: sent once, with a working link", async (name, first, second) => {
      vi.useFakeTimers({ toFake: ["Date"] });
      const email = `${name.replaceAll(/[ ,]+/g, "-")}@example.com`;
      const earlier = await askedBefore(email, 1);

      await signUpUnsent(email, answering(first, second), ids([1]));

      const row = await rowOf(email);
      expect(row?.token).not.toBe(earlier?.token);
      expect(scopeOf(row)).toEqual([0, 1]);
      expect(deliveredTo(email)).toHaveLength(2);
      expect(new Set(mailsTo(email).map((mail) => mail.key)).size).toBe(2);

      // it counts as sent: the day holds
      const tries = mailsTo(email).length;
      hoursPass(23);
      await signUp(email, ids([0]));
      expect(mailsTo(email)).toHaveLength(tries);
      expect(await confirming(row?.token)).toBeNull();
    });

    test("that is refused keeps the link the first may have delivered", async () => {
      const email = "lost-then-refused@example.com";
      await askedBefore(email, 1);

      await signUpUnsent(email, answering(lost, tooMany), ids([1]));

      const row = await rowOf(email);
      const tries = mailsTo(email).length;
      await signUp(email, ids([1]));
      expect(mailsTo(email)).toHaveLength(tries + 1);
      expect(await confirming(row?.token)).toBeNull();
    });

    test.each([
      ["a full quota", "429", tooMany],
      ["a repeat in progress", "409", inProgress],
    ])("does not follow %s", async (_, name, answer) => {
      const email = `refused-${name}@example.com`;
      const delivered = await askedBefore(email, 1);

      await signUpUnsent(email, answering(answer, taken), ids([1]));

      expect(mailsTo(email)).toHaveLength(1);
      expect(linkOf(await rowOf(email))).toEqual(linkOf(delivered));
    });
  });

  const outcomes = {
    sent: answering(taken),
    refused: refusedSend,
    unreached: answering(unreached),
    "lost once": answering(lost, taken),
    "a 502 once": answering(serverError(502), taken),
    "in progress": answering(lost, inProgress),
    "lost twice": lostAnswer,
  };
  const names = Object.keys(outcomes) as (keyof typeof outcomes)[];

  test.each(names.flatMap((a) => names.map((b) => [a, b] as const)))(
    "at most one e-mail a day: %s, then %s",
    async (first, second) => {
      vi.useFakeTimers({ toFake: ["Date"] });
      const email = `mix-${first}-${second}@example.com`.replaceAll(" ", "-");
      // after one lost twice, another message may be a second e-mail
      const others = first !== "lost twice" && second !== "lost twice";
      const asking = (asked: number[]) => ids(others ? asked : [0]);

      await signUpUnsent(email, outcomes[first], ids([0]));
      hoursPass(5);
      await signUpUnsent(email, outcomes[second], asking([1]));
      for (const asked of [[0, 1], [1], [], [0], [1]]) {
        hoursPass(5);
        await signUp(email, asking(asked));
      }

      const times = deliveredTo(email).map((mail) => mail.at);
      expect(times.length).toBeGreaterThan(0);
      for (const [i, at] of times.slice(1).entries()) {
        expect(at - (times[i] ?? 0)).toBeGreaterThanOrEqual(DAY_MS);
      }
    },
  );

  describe("a send that fails late", () => {
    /** The answer waits for `fail`; until then other sends go through. */
    async function signUpWaiting(email: string, pageComponents: number[]) {
      const deliver = globalThis.fetch;
      const asked = Promise.withResolvers<void>();
      const answer = Promise.withResolvers<Response>();
      globalThis.fetch = () => {
        asked.resolve();
        return answer.promise;
      };
      await post(email, pageComponents);
      const settled = runFollowUps();
      await asked.promise;
      globalThis.fetch = deliver;
      return async (how: "refused" | "lost") => {
        const logs = [
          vi.spyOn(console, "error").mockImplementation(() => {}),
          vi.spyOn(console, "warn").mockImplementation(() => {}),
        ];
        const broken = new TypeError("fetch failed");
        globalThis.fetch = () => Promise.reject(broken);
        if (how === "lost") answer.reject(broken);
        else answer.resolve(refused(422, "validation_error"));
        await settled;
        globalThis.fetch = deliver;
        for (const log of logs) log.mockRestore();
      };
    }

    const meanwhile = {
      "a newer send": async (email: string) => {
        hoursPass(25);
        await signUp(email, ids([1]));
      },
      "a confirmed row": async (email: string) => {
        expect(await confirming((await rowOf(email))?.token)).toBeNull();
      },
      "an ended row": async (email: string) => {
        const token = (await rowOf(email))?.token ?? "";
        await caller().statusPage.unsubscribe({ token, domain: slug });
      },
    };

    test.each(
      (["refused", "lost"] as const).flatMap((how) =>
        (Object.keys(meanwhile) as (keyof typeof meanwhile)[]).map(
          (what) => [how, what] as const,
        ),
      ),
    )("%s, leaves %s as it is", async (how, what) => {
      const email = `late-${how}-${what.replaceAll(" ", "-")}@example.com`;
      await askedBefore(email, 1);
      const fail = await signUpWaiting(email, ids([1]));
      await meanwhile[what](email);
      const before = await rowOf(email);

      await fail(how);

      expect(await rowOf(email)).toEqual(before);
      expect(scopeOf(before)).toEqual([0, 1]);
      followUps.length = 0;
    });
  });

  const rowsOf = (email: string) =>
    db.query.pageSubscriber.findMany({
      where: eq(pageSubscriber.email, email),
    });

  /** Signs up and ends the subscription by the link in that e-mail. */
  async function signUpAndLeave(email: string, confirm: boolean) {
    await signUp(email);
    const token = (await rowOf(email))?.token ?? "";
    if (confirm) await caller().statusPage.verifyEmail({ slug, token });
    await caller().statusPage.unsubscribe({ token, domain: slug });
    followUps.length = 0;
  }

  test("ending an unconfirmed sign-up does not reset the day", async () => {
    const email = "ended-unconfirmed@example.com";
    await signUpAndLeave(email, false);
    const before = await rowsOf(email);

    await signUp(email);

    expect(mailsTo(email)).toHaveLength(1);
    expect(await rowsOf(email)).toEqual(before);

    await sentHoursAgo(email, 25);
    await signUp(email);

    expect(mailsTo(email)).toHaveLength(2);
    expect(await rowsOf(email)).toHaveLength(2);
  });

  test("a confirmed subscriber who left signs up anew at once", async () => {
    const email = "left@example.com";
    await signUpAndLeave(email, true);

    await signUp(email);

    expect(mailsTo(email)).toHaveLength(2);
    expect(await rowsOf(email)).toHaveLength(2);
  });

  test("the e-mail names the chosen services, in the page's order", async () => {
    const api = await createPageComponent(workspaceId, pageId, {
      name: "API",
      order: 11,
    });
    const web = await createPageComponent(workspaceId, pageId, {
      name: "Web app",
      order: 10,
    });
    const email = "names@example.com";

    await signUp(email, [api.id, web.id]);

    expect(mailsTo(email)[0]?.body).toContain(
      "Once confirmed, you get email updates about: Web app, API. The link is valid for 7 days.",
    );
  });

  test.each([
    ["a new address", "twice-new@example.com", false],
    ["a sign-up a day old", "twice-old@example.com", true],
  ])("two requests at once for %s send one e-mail", async (_, email, old) => {
    if (old) {
      await signUp(email);
      await sentHoursAgo(email, 25);
    }
    const mails = mailsTo(email).length;

    expect(await Promise.all([post(email), post(email)])).toEqual([
      success,
      success,
    ]);
    await runFollowUps();

    expect(mailsTo(email)).toHaveLength(mails + 1);
  });

  test("a resend that fails keeps the delivered link and lets the next try send", async () => {
    const email = "resend-unsent@example.com";
    await signUp(email);
    await sentHoursAgo(email, 25);
    const delivered = await rowOf(email);

    await signUpUnsent(email, refusedSend);
    expect((await rowOf(email))?.expiresAt).toEqual(delivered?.expiresAt);

    await signUp(email);

    expect(mailsTo(email)).toHaveLength(2);
    expect(
      await reasonOf(
        caller().statusPage.verifyEmail({
          slug,
          token: delivered?.token ?? "",
        }),
      ),
    ).toBeNull();
  });

  test("a send that succeeds leaves the link working", async () => {
    const email = "delivered@example.com";
    await post(email);
    await runFollowUps();
    const delivered = await rowOf(email);

    await post(email);
    await runFollowUps();

    expect(mailsTo(email)).toHaveLength(1);
    expect(await rowOf(email)).toEqual(delivered);
    expect(delivered?.expiresAt?.getTime()).toBeGreaterThan(Date.now());
  });
});
