// What the server writes for a page at `status.acme.com/en`: status JSON,
// markdown, feeds and the host's sitemap.
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, test, vi } from "vitest";

type Row = {
  slug: string;
  customDomain: string;
  workspaceId: number;
  accessType: string;
  allowIndex: boolean;
  defaultLocale: string;
};

const state = vi.hoisted(() => ({ pages: [] as Row[] }));

const find = vi.hoisted(
  () => (value: string) =>
    state.pages.find(
      (page) => page.slug === value || page.customDomain === value,
    ) ?? null,
);

// one open report, one maintenance still to come and one monitor
const content = vi.hoisted(() => {
  const at = new Date("2026-06-19T11:00:00.000Z");
  const later = new Date("2999-01-01T00:00:00.000Z");
  const component = { id: 11, name: "API", status: "degraded" };
  const links = [{ pageComponentId: 11, pageComponent: component }];
  const report = {
    id: 7,
    title: "Slow API",
    status: "investigating",
    createdAt: at,
    updatedAt: at,
    statusReportUpdates: [
      {
        id: 1,
        status: "investigating",
        message: "Looking into it",
        date: at,
        statusReportUpdateToPageComponents: [],
      },
    ],
    statusReportsToPageComponents: links,
  };
  const maintenance = {
    id: 5,
    title: "Database upgrade",
    message: "Short downtime",
    from: at,
    to: later,
    maintenanceUpdates: [],
    maintenancesToPageComponents: links,
  };
  const monitor = {
    id: 3,
    name: "API monitor",
    description: "",
    status: "success",
    public: true,
    data: {},
  };
  const page = (row: Row) => ({
    ...row,
    id: 3,
    title: row.slug,
    description: "",
    status: "degraded",
    whiteLabel: false,
    homepageUrl: null,
    contactUrl: null,
    configuration: null,
    updatedAt: at,
    trackers: [{ type: "component", component }],
    // the second has no page of its own
    monitors: [monitor, { ...monitor, id: 4, public: false }],
    pageComponents: [component],
    pageComponentGroups: [],
    maintenances: [maintenance],
    statusReports: [report],
  });
  const uptime = [
    {
      pageComponentId: 11,
      name: "API",
      uptime: "100%",
      data: [{ day: at.toISOString(), bar: [] }],
    },
  ];
  return { page, uptime, report, maintenance, monitor };
});

vi.mock("@openstatus/services/public-status-page", () => {
  const get = async ({ input }: { input: { slug: string } }) =>
    find(input.slug);
  return {
    getPublicStatusPageRow: get,
    getPublicStatusPageIndexing: get,
    getPublicStatusPageOwner: get,
    listPublicStatusPagesByDomain: async ({
      input,
    }: {
      input: { customDomains: string[] };
    }) =>
      state.pages.filter((page) =>
        input.customDomains.includes(page.customDomain),
      ),
  };
});

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-forwarded-host": "status.acme.com" }),
  cookies: async () => ({ get: () => undefined }),
}));

vi.mock("@/lib/auth", () => ({ auth: async () => null }));

vi.mock("next-intl/server", async (original) => ({
  ...(await original<typeof import("next-intl/server")>()),
  getExtracted: async () => (message: string) => message,
}));

vi.mock("@/lib/trpc/server", () => {
  type Query = { name: string; slug: string; id?: number };
  const procedure = (name: string) => ({
    queryOptions: ({ slug, id }: { slug: string; id?: number }) => {
      const query: Query = { name, slug, id };
      return { ...query, queryKey: query };
    },
  });
  const read = ({ name, slug, id }: Query) => {
    const row = find(slug);
    if (!row) return null;
    const details: Record<string, { id: number } | unknown[]> = {
      getUptime: content.uptime,
      getMonitor: content.monitor,
      getReport: content.report,
      getMaintenance: content.maintenance,
    };
    const detail = details[name];
    if (!detail) return content.page(row);
    return "id" in detail && detail.id !== id ? null : detail;
  };
  const names = [
    "get",
    "getLight",
    "getGate",
    "getUptime",
    "getMonitor",
    "getReport",
    "getMaintenance",
  ];
  return {
    trpc: {
      statusPage: Object.fromEntries(
        names.map((name) => [name, procedure(name)]),
      ),
    },
    getQueryClient: () => ({
      fetchQuery: async (query: Query) => read(query),
      prefetchQuery: async () => {},
      getQueryData: (query: Query) => read(query),
    }),
    HydrateClient: ({ children }: { children: unknown }) => children,
  };
});

const { GET: getStatus } = await import("@/app/api/status/[[...path]]/route");
const { GET: getV2 } = await import("@/app/api/v2/[[...path]]/route");
const { GET: getMarkdown } =
  await import("@/app/api/markdown/[[...path]]/route");
const { GET: getFeed } =
  await import("@/app/(status-page)/[domain]/[locale]/(public)/feed/[type]/route");
const { default: sitemap } = await import("@/app/sitemap");
const { generateMetadata: pageMetadata } =
  await import("@/app/(status-page)/[domain]/layout");
const { generateMetadata: overviewMetadata } =
  await import("@/app/(status-page)/[domain]/[locale]/(public)/page");
const { generateMetadata: eventsMetadata } =
  await import("@/app/(status-page)/[domain]/[locale]/(public)/events/(list)/layout");
const { generateMetadata: monitorsMetadata } =
  await import("@/app/(status-page)/[domain]/[locale]/(public)/monitors/(list)/layout");
const report =
  await import("@/app/(status-page)/[domain]/[locale]/(public)/events/(view)/report/[id]/layout");
const maintenance =
  await import("@/app/(status-page)/[domain]/[locale]/(public)/events/(view)/maintenance/[id]/layout");
const monitor =
  await import("@/app/(status-page)/[domain]/[locale]/(public)/monitors/[id]/layout");

const page = (
  slug: string,
  customDomain: string,
  defaultLocale = "en",
): Row => ({
  slug,
  customDomain,
  workspaceId: 1,
  accessType: "public",
  allowIndex: true,
  defaultLocale,
});

const HOST_PAGE = page("acme", "status.acme.com", "pt");
const EN_PAGE = page("acme-en", "status.acme.com/en");
const BASE = "https://status.acme.com/en";

beforeEach(() => {
  state.pages = [HOST_PAGE, EN_PAGE];
});

const request = (path: string, headers: Record<string, string> = {}) =>
  new NextRequest(`https://status.acme.com${path}`, {
    headers: { "x-forwarded-host": "status.acme.com", ...headers },
  });

describe("status JSON", () => {
  const call = async (
    path: string[],
    { handler = getStatus, headers = {} }: CallOptions = {},
  ) => {
    const response = await handler(
      request(`/api/status/${path.join("/")}`, headers),
      { params: Promise.resolve({ path }) },
    );
    return { status: response.status, page: (await response.json()).page };
  };
  type CallOptions = {
    handler?: typeof getStatus;
    headers?: Record<string, string>;
  };

  test("the proxy's rewrite names the page under the path", async () => {
    const headers = { "x-mount-path": "en" };
    expect(await call(["en", "summary.json"], { headers })).toMatchObject({
      status: 200,
      page: { name: "acme-en", url: BASE },
    });
  });

  test("without a path, the host's page", async () => {
    expect((await call(["summary.json"])).page.name).toBe("acme");
  });

  test.each(["en", "pt", "acme", "acme-en", "status.acme.com"])(
    "asked for directly, /api/status/%s is no second address",
    async (segment) => {
      expect((await call([segment, "summary.json"])).status).toBe(404);
    },
  );

  test("the Statuspage API names a page under a path, and no other", async () => {
    const get = (segment: string) =>
      call([segment, "summary.json"], { handler: getV2 });
    expect((await get("en")).page.name).toBe("acme-en");
    expect((await get("pt")).status).toBe(404);
    expect((await get("status.acme.com")).status).toBe(404);
  });

  test("a page without a custom domain keeps its slug in the path", async () => {
    state.pages = [page("beta", "")];
    const headers = { "x-forwarded-host": "beta.openstatus.dev" };
    expect((await call(["beta", "summary.json"], { headers })).status).toBe(
      200,
    );
  });
});

test("markdown is served at the page's address, not at the rewrite of it", async () => {
  state.pages = [HOST_PAGE];
  const get = async (path: string[], headers?: Record<string, string>) => {
    const response = await getMarkdown(request("/.md", headers), {
      params: Promise.resolve({ path }),
    });
    return response.status;
  };
  const byHost = ["status.acme.com", "en"];
  expect(await get(byHost, { "x-md-source": "url" })).toBe(200);
  expect(await get(byHost)).toBe(404);
  // nor by its slug, unless the slug is all it has
  expect(await get(["acme", "en"])).toBe(404);
  expect(await get(["acme", "en", "events", "report", "7"])).toBe(404);
  state.pages = [page("beta", "")];
  expect(await get(["beta", "en"])).toBe(200);
});

const HOME = "/en/.md";
const EVENTS = "/en/events.md";
const MONITORS = "/en/monitors.md";
const REPORT = "/en/events/report/7.md";
const MAINTENANCE = "/en/events/maintenance/5.md";

test.each([
  [
    "/en.md",
    [],
    [
      MONITORS,
      EVENTS,
      REPORT,
      MAINTENANCE,
      "/en/api/status/current.json",
      "/en/api/status/summary.json",
      "/en/llms.txt",
    ],
  ],
  ["/en/monitors.md", ["monitors"], [HOME, EVENTS, "/en/monitors/3.md"]],
  ["/en/monitors/3.md", ["monitors", "3"], [HOME, MONITORS]],
  ["/en/events.md", ["events"], [HOME, MONITORS, REPORT, MAINTENANCE]],
  ["/en/events/report/7.md", ["events", "report", "7"], [HOME, EVENTS]],
  [
    "/en/events/maintenance/5.md",
    ["events", "maintenance", "5"],
    [HOME, EVENTS],
  ],
])("%s keeps every link under the path", async (url, rest, expected) => {
  const path = ["acme-en", "en", ...rest];
  const response = await getMarkdown(request(url, { "x-md-source": "url" }), {
    params: Promise.resolve({ path }),
  });
  expect(response.status).toBe(200);
  const body = await response.text();
  // link targets and bare paths alike
  const targets = [...body.matchAll(/(?:^|[\s(])(\/[^\s)|]*)/gm)].map(
    (match) => match[1],
  );
  expect(targets.filter((target) => !target.startsWith("/en/"))).toEqual([]);
  // an empty document would pass the check above
  expect(targets).toEqual(expect.arrayContaining(expected));
});

test.each(["rss", "atom"])(
  "%s links and ids are under the path",
  async (type) => {
    const response = await getFeed(request(`/en/feed/${type}`), {
      params: Promise.resolve({ domain: "acme-en", type }),
    });
    const body = await response.text();
    expect(body).toContain(`${BASE}/events/report/7`);
    expect(body).toContain(`${BASE}/feed/${type}`);
    // every address of this host, whichever tag or attribute holds it
    const own = body.match(/https:\/\/status\.acme\.com[^\s<"\]]*/g) ?? [];
    expect(own.filter((url) => !url.startsWith(BASE))).toEqual([]);
  },
);

describe("what a screen says about its address", () => {
  const ROOT = "https://status.acme.com";
  const shared = [
    [
      "",
      (domain: string) =>
        overviewMetadata({
          params: Promise.resolve({ domain }),
          searchParams: Promise.resolve({}),
        }),
    ],
    [
      "/events",
      (domain: string) =>
        eventsMetadata({
          params: Promise.resolve({ domain, locale: "en" }),
        }),
    ],
    [
      "/monitors",
      (domain: string) =>
        monitorsMetadata({ params: Promise.resolve({ domain }) }),
    ],
  ] as const;

  test.each(shared)("%s names its translations", async (path, metadata) => {
    const languages = {
      pt: `${ROOT}${path}`,
      en: `${BASE}${path}`,
      "x-default": `${ROOT}${path}`,
    };
    expect((await metadata("acme")).alternates).toMatchObject({
      canonical: `${ROOT}${path}`,
      languages,
    });
    expect((await metadata("acme-en")).alternates).toMatchObject({
      canonical: `${BASE}${path}`,
      languages,
    });
  });

  test.each(shared)("%s alone names none", async (path, metadata) => {
    state.pages = [HOST_PAGE, page("beta", "", "fr")];
    const alone = (await metadata("acme")).alternates;
    expect(alone?.canonical).toBe(`${ROOT}${path}`);
    expect(alone).not.toHaveProperty("languages");
    expect((await metadata("beta")).alternates).not.toHaveProperty("languages");
  });

  const picture = {
    url: `${ROOT}/assets/og.png`,
    width: 1200,
    height: 630,
    type: "image/png",
    alt: "nchats Status",
  };

  test.each([
    ["acme", "shows the host's picture", [picture]],
    ["acme-en", "shows the host's picture", [picture]],
    ["beta", "has no host of its own to show one from", []],
  ])("a shared link to %s %s", async (domain, _, images) => {
    state.pages = [HOST_PAGE, EN_PAGE, page("beta", "")];
    const { openGraph, twitter } = await pageMetadata({
      params: Promise.resolve({ domain }),
    });
    expect(openGraph).toMatchObject({ images });
    expect(twitter).toMatchObject({ card: "summary_large_image", images });
  });

  test.each([
    ["/events/report/7", report, "7"],
    ["/events/maintenance/5", maintenance, "5"],
    ["/monitors/3", monitor, "3"],
  ])("%s belongs to one page", async (path, layout, id) => {
    const params = Promise.resolve({
      domain: "acme-en",
      id,
      locale: "en" as const,
    });
    const { alternates } = await layout.generateMetadata({ params });
    expect(alternates?.canonical).toBe(`${BASE}${path}`);
    expect(alternates).not.toHaveProperty("languages");

    expect(await layout.default({ children: null, params })).toBeDefined();
    await expect(
      layout.default({
        children: null,
        params: Promise.resolve({ domain: "acme-en", id: "999" }),
      }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
  });
});

describe("sitemap", () => {
  const urls = async () => (await sitemap()).map((entry) => entry.url);

  test("lists the host's page and the pages under its paths", async () => {
    const pageUrls = (base: string) =>
      [
        "",
        "/events",
        "/monitors",
        "/monitors/3",
        "/events/report/7",
        "/events/maintenance/5",
      ].map((path) => base + path);
    expect(await urls()).toEqual([
      ...pageUrls("https://status.acme.com"),
      ...pageUrls(BASE),
    ]);
  });

  test("leaves a gated or unindexed page out", async () => {
    state.pages = [HOST_PAGE, { ...EN_PAGE, accessType: "password" }];
    expect(await urls()).not.toContain(BASE);
    state.pages = [{ ...HOST_PAGE, allowIndex: false }, EN_PAGE];
    expect((await urls())[0]).toBe(BASE);
  });
});
