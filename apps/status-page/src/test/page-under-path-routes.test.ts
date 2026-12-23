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
    monitors: [monitor],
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
  };
});

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-forwarded-host": "status.acme.com" }),
  cookies: async () => ({ get: () => undefined }),
}));

vi.mock("@/lib/auth", () => ({ auth: async () => null }));

vi.mock("@/lib/trpc/server", () => {
  const procedure = (name: string) => ({
    queryOptions: (input: { slug: string }) => ({ name, slug: input.slug }),
  });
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
      fetchQuery: async ({ name, slug }: { name: string; slug: string }) => {
        const row = find(slug);
        if (!row) return null;
        const details: Record<string, unknown> = {
          getUptime: content.uptime,
          getMonitor: content.monitor,
          getReport: content.report,
          getMaintenance: content.maintenance,
        };
        return details[name] ?? content.page(row);
      },
    }),
  };
});

const { GET: getStatus } = await import("@/app/api/status/[[...path]]/route");
const { GET: getMarkdown } =
  await import("@/app/api/markdown/[[...path]]/route");
const { GET: getFeed } =
  await import("@/app/(status-page)/[domain]/[locale]/(public)/feed/[type]/route");
const { default: sitemap } = await import("@/app/sitemap");

const page = (slug: string, customDomain: string): Row => ({
  slug,
  customDomain,
  workspaceId: 1,
  accessType: "public",
  allowIndex: true,
});

const HOST_PAGE = page("acme", "status.acme.com");
const EN_PAGE = page("acme-en", "status.acme.com/en");
const BASE = "https://status.acme.com/en";

beforeEach(() => {
  state.pages = [HOST_PAGE, EN_PAGE];
});

const request = (path: string) =>
  new NextRequest(`https://status.acme.com${path}`, {
    headers: { "x-forwarded-host": "status.acme.com" },
  });

describe("status JSON", () => {
  const call = async (path: string[]) => {
    const response = await getStatus(request(`/api/status/${path.join("/")}`), {
      params: Promise.resolve({ path }),
    });
    return (await response.json()).page;
  };

  test("the path names the page under it", async () => {
    expect(await call(["en", "summary.json"])).toMatchObject({
      name: "acme-en",
      url: BASE,
    });
  });

  test("without a path, or with one no page has, the host's page", async () => {
    expect((await call(["summary.json"])).name).toBe("acme");
    expect((await call(["pt", "summary.json"])).name).toBe("acme");
  });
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
  const response = await getMarkdown(request(url), {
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
