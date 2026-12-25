import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

type Row = Record<string, unknown> & { slug: string; customDomain: string };

// stands in for the page table: found by slug or by address, like the service
const state = vi.hoisted(() => ({
  pages: [] as Row[],
  database: "up" as "up" | "down" | "hanging",
}));

vi.mock("@openstatus/services/public-status-page", () => {
  const find = (slug: string) =>
    state.pages.find(
      (page) =>
        page.slug === slug.toLowerCase() ||
        page.customDomain === slug.toLowerCase(),
    ) ?? null;
  type Args = { input: { slug: string } };
  const answer = async () => {
    if (state.database === "down") {
      throw Object.assign(
        new Error("Failed query: select … params: status.acme.com", {
          cause: new Error("fetch failed"),
        }),
        { query: "select …", params: ["status.acme.com"] },
      );
    }
    if (state.database === "hanging") await new Promise(() => {});
  };
  return {
    // `unparsable` stands for a stored row the service can no longer read
    getPublicStatusPageRow: async ({ input }: Args) => {
      await answer();
      const page = find(input.slug);
      return page?.unparsable ? null : page;
    },
    getPublicStatusPageOwner: async ({ input }: Args) => {
      await answer();
      return find(input.slug);
    },
  };
});

vi.mock("@/lib/auth", () => ({ auth: async () => null }));

const { default: proxy, config } = await import("./proxy");
const { READ_LIMIT_MS } = await import("./lib/read-limit");

function makePage(overrides: Partial<Row> & Pick<Row, "slug">): Row {
  return {
    workspaceId: 1,
    customDomain: "",
    defaultLocale: "en",
    locales: null,
    accessType: "public",
    password: "",
    authEmailDomains: [],
    allowedIpRanges: [],
    ...overrides,
  };
}

const HOST_PAGE = makePage({
  slug: "acme",
  customDomain: "status.acme.com",
  defaultLocale: "pt",
});
const EN_PAGE = makePage({
  slug: "acme-en",
  customDomain: "status.acme.com/en",
});

beforeEach(() => {
  state.pages = [HOST_PAGE, EN_PAGE];
  state.database = "up";
});

async function request(path: string, headers: Record<string, string> = {}) {
  const response = await proxy(
    new NextRequest(`https://status.acme.com${path}`, {
      headers: { "x-forwarded-host": "status.acme.com", ...headers },
    }),
  );
  const to = (header: string) => {
    const value = response.headers.get(header);
    if (!value) return null;
    const url = new URL(value);
    return `${url.pathname}${url.search}`;
  };
  return {
    rewrite: to("x-middleware-rewrite"),
    redirect: to("location"),
    mountPath: response.headers.get("x-middleware-request-x-mount-path"),
  };
}

describe("a page under a path, beside the host's page", () => {
  test.each([
    ["/", "/acme/pt"],
    ["/events", "/acme/pt/events"],
    ["/pt/events", "/acme/pt/events"],
    ["/en", "/acme-en/en"],
    ["/en/events/report/1", "/acme-en/en/events/report/1"],
    ["/en/verify/tok", "/acme-en/en/verify/tok"],
    ["/en/feed/rss", "/acme-en/en/feed/rss"],
  ])("%s → %s", async (path, rewrite) => {
    expect(await request(path)).toMatchObject({ rewrite, redirect: null });
  });

  // a rewrite to a route the app does not have, which is a 404
  test.each([
    ["/status.acme.com", "/acme/pt/status.acme.com"],
    ["/status.acme.com/en", "/acme/pt/status.acme.com/en"],
    ["/Status.Acme.com/en/events", "/acme/pt/Status.Acme.com/en/events"],
    ["/en/status.acme.com/en", "/acme-en/en/status.acme.com/en"],
  ])("the host in the path %s is no second address", async (path, rewrite) => {
    expect((await request(path)).rewrite).toBe(rewrite);
  });

  test("`/en` without such a page is the host's page in English", async () => {
    state.pages = [HOST_PAGE];
    expect((await request("/en/events")).rewrite).toBe("/acme/en/events");
  });

  test("another workspace cannot take a path of the host", async () => {
    state.pages = [HOST_PAGE, { ...EN_PAGE, workspaceId: 2 }];
    expect((await request("/en")).rewrite).toBe("/acme/en");
  });

  test("nor when the host's own row can no longer be read", async () => {
    state.pages = [
      { ...HOST_PAGE, unparsable: true },
      { ...EN_PAGE, workspaceId: 2 },
    ];
    expect((await request("/en")).rewrite).toBe("/_not-found");
  });

  test("works without a page at the host itself", async () => {
    state.pages = [EN_PAGE];
    expect((await request("/en")).rewrite).toBe("/acme-en/en");
    expect((await request("/")).rewrite).toBe("/_not-found");
  });

  test.each([
    "summary.json",
    "status.json",
    "current.json",
    "components.json",
    "incidents.json",
  ])("status JSON %s", async (file) => {
    expect(await request(`/en/api/status/${file}?pw=x`)).toMatchObject({
      rewrite: `/api/status/en/${file}?pw=x`,
      mountPath: "en",
    });
  });

  test.each([
    "/en/api/health",
    "/en/api/trpc/lambda",
    "/en/api/auth/session",
    "/en/api/v2/summary.json",
    "/en/api/status/a/summary.json",
    "/en/api/unsubscribe/tok",
  ])("%s reaches no API route", async (path) => {
    expect((await request(path)).rewrite).toBe(`/acme-en${path}`);
  });

  // mail services post to it without a session, whatever gate the page has
  test("the proxy leaves one-click unsubscribe alone", () => {
    const runsOn = (path: string) =>
      config.matcher.some((pattern) => new RegExp(`^${pattern}$`).test(path));
    expect(runsOn("/api/unsubscribe/tok")).toBe(false);
    expect(runsOn("/unsubscribe/tok")).toBe(true);
  });

  test.each([
    ["/en/.md", "/api/markdown/acme-en/en"],
    ["/en.md", "/api/markdown/acme-en/en"],
    ["/en/events.md", "/api/markdown/acme-en/en/events"],
  ])("markdown %s", async (path, rewrite) => {
    expect((await request(path)).rewrite).toBe(rewrite);
  });

  test("markdown by Accept header", async () => {
    const headers = { accept: "text/markdown" };
    expect((await request("/en", headers)).rewrite).toBe(
      "/api/markdown/acme-en/en",
    );
    expect((await request("/", headers)).rewrite).toBe(
      "/api/markdown/status.acme.com/en",
    );
  });

  test("its own gate applies, and stays under the path", async () => {
    state.pages = [
      HOST_PAGE,
      {
        ...EN_PAGE,
        accessType: "ip-restriction",
        allowedIpRanges: ["10.0.0.0/8"],
      },
    ];
    expect((await request("/en/events")).redirect).toBe("/en/restricted");
    expect((await request("/")).redirect).toBeNull();
  });
});

describe.each(["down", "hanging"] as const)("a %s database", (database) => {
  const BROWSER = {
    accept: "text/html,application/xhtml+xml,*/*;q=0.8",
    "accept-language": "pt-BR,pt;q=0.9,en;q=0.8",
  };

  beforeEach(() => {
    state.database = database;
    vi.useFakeTimers();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  async function ask(
    url: string,
    headers: Record<string, string> = BROWSER,
    method = "GET",
  ) {
    const { host } = new URL(url);
    const pending = proxy(
      new NextRequest(url, {
        method,
        headers: { "x-forwarded-host": host, ...headers },
      }),
    );
    await vi.advanceTimersByTimeAsync(READ_LIMIT_MS);
    const response = await pending;
    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("retry-after")).toBe("30");
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(vi.mocked(console.error).mock.calls).toEqual([
      [
        "Error resolving a status page:",
        new Error(
          database === "down"
            ? "fetch failed"
            : `No answer within ${READ_LIMIT_MS} ms`,
        ),
      ],
    ]);
    const rewrite = response.headers.get("x-middleware-rewrite");
    return {
      page: rewrite && rewrite.replace(new URL(url).origin, ""),
      type: response.headers.get("content-type"),
      body: await response.text(),
    };
  }

  test.each([
    ["the visitor's, where the address names none", "/", "pt"],
    ["the address's", "/en", "en"],
    ["the address's, on a page below it", "/en/events/report/1", "en"],
    ["the visitor's, on a page of the host", "/manage/tok", "pt"],
  ])("a page is answered in %s language", async (_, path, locale) => {
    const { page } = await ask(`https://status.acme.com${path}`);
    expect(page).toBe(`/_unavailable/${locale}`);
  });

  test("so is a page named by the first part of the path", async () => {
    const { page } = await ask("https://localhost:3000/acme/en/events");
    expect(page).toBe("/_unavailable/en");
  });

  test("the answer keeps nothing of a password in the address", async () => {
    const { page } = await ask("https://status.acme.com/?pw=s3cret");
    expect(page).toBe("/_unavailable/pt");
  });

  test.each(["/feed/rss", "/en/feed/atom", "/badge", "/badge/v2", "/llms.txt"])(
    "%s is no page, even in a browser",
    async (path) => {
      expect(await ask(`https://status.acme.com${path}`)).toEqual({
        page: null,
        type: "text/plain; charset=utf-8",
        body: "Service Unavailable",
      });
    },
  );

  test.each(["/feed/json", "/en/feed/json", "/en/api/status/summary.json"])(
    "%s stays JSON",
    async (path) => {
      const { page, type, body } = await ask(`https://status.acme.com${path}`);
      expect(page).toBeNull();
      expect(type).toBe("application/json");
      expect(JSON.parse(body)).toEqual({ error: "Service Unavailable" });
    },
  );

  test.each([
    ["markdown", "/en/events.md", BROWSER, "GET"],
    ["a click inside an open page", "/events", { accept: "*/*" }, "GET"],
    ["a picture", "/logo.png", { accept: "image/avif,*/*;q=0.8" }, "GET"],
    ["a form", "/login", BROWSER, "POST"],
  ])("%s gets a plain answer", async (_, path, headers, method) => {
    const { page, type } = await ask(
      `https://status.acme.com${path}`,
      headers,
      method,
    );
    expect(page).toBeNull();
    expect(type).toBe("text/plain; charset=utf-8");
  });
});
