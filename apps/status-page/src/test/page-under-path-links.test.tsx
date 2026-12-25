// Guard for upstream updates: a page at `status.acme.com/en` shares its host
// with the page of `status.acme.com`, so every link it renders has to stay
// under `/en`. The sign-in redirects run in event handlers, which a server
// render never calls: `page-address.test.ts` covers their helper.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

import type { StatusPageAppRouter } from "@openstatus/api/src/status-page";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createTRPCClient } from "@trpc/client";
import { createTRPCOptionsProxy } from "@trpc/tanstack-react-query";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mutation = vi.hoisted(() => ({
  state: { isSuccess: false, isPending: false, isError: false } as Record<
    string,
    unknown
  >,
}));

// a server render runs no effects, so a mutation's outcome is set by hand
vi.mock("@tanstack/react-query", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-query")>()),
  useMutation: () => ({ mutate: () => {}, ...mutation.state }),
}));

// the event badges sit in a hover card, which renders nothing until opened
vi.mock("@openstatus/ui/components/blocks/status-bar", async (original) => ({
  ...(await original<
    typeof import("@openstatus/ui/components/blocks/status-bar")
  >()),
  StatusBar: ({
    data,
    renderEvent,
  }: {
    data: { events: unknown[] }[];
    renderEvent: (event: unknown, index: number) => ReactNode;
  }) => <>{data.flatMap((day) => day.events).map(renderEvent)}</>,
  StatusBarEvent: () => <span>event</span>,
}));

const { default: EventsPage } =
  await import("@/app/(status-page)/[domain]/[locale]/(public)/events/(list)/page");
const { default: MaintenancePage } =
  await import("@/app/(status-page)/[domain]/[locale]/(public)/events/(view)/maintenance/[id]/page");
const { default: ReportPage } =
  await import("@/app/(status-page)/[domain]/[locale]/(public)/events/(view)/report/[id]/page");
const { default: ManagePage } =
  await import("@/app/(status-page)/[domain]/[locale]/(public)/manage/[token]/page");
const { default: MonitorPage } =
  await import("@/app/(status-page)/[domain]/[locale]/(public)/monitors/[id]/page");
const { default: MonitorsPage } =
  await import("@/app/(status-page)/[domain]/[locale]/(public)/monitors/(list)/page");
const { default: UnsubscribePage } =
  await import("@/app/(status-page)/[domain]/[locale]/(public)/unsubscribe/[token]/page");
const { default: VerifyPage } =
  await import("@/app/(status-page)/[domain]/[locale]/(public)/verify/[token]/page");
const { Client } =
  await import("@/app/(status-page)/[domain]/[locale]/(public)/client");
const { BoardFooter } = await import("@/components/nav/board-footer");
const { Footer } = await import("@/components/nav/footer");
const { Header } = await import("@/components/nav/header");
const { StatusPageProvider } =
  await import("@/components/status-page/floating-button");
const { resolvePathnamePrefix } = await import("@/lib/resolve-pathname-prefix");
const { TRPCProvider } = await import("@/lib/trpc/client");
const { navigationState } = await import("@/test/next-navigation.mock");
const { pathnamePrefix } = await import("@/test/use-pathname-prefix.mock");
// the query steps past the import map, which swaps the hook for that double
const { usePathnamePrefix: useRealPrefix } =
  // @ts-expect-error -- TypeScript knows no module by this name
  (await import("@/hooks/use-pathname-prefix?real")) as typeof import("@/hooks/use-pathname-prefix");

const ORIGIN = "https://status.acme.com";
const slug = "acme-en";
const day = new Date("2026-06-19T11:00:00.000Z");
const component = { id: 11, name: "API" };

const update = {
  id: 1,
  date: day,
  status: "investigating",
  message: "Looking into it",
  statusReportUpdateToPageComponents: [],
};
const report = {
  id: 7,
  title: "Slow API",
  status: "investigating",
  createdAt: day,
  statusReportUpdates: [update],
  statusReportsToPageComponents: [{ pageComponent: component }],
};
const maintenance = {
  id: 5,
  title: "Database upgrade",
  message: "Short downtime",
  from: day,
  to: day,
  maintenanceUpdates: [],
  maintenancesToPageComponents: [{ pageComponent: component }],
};
const monitor = {
  id: 3,
  name: "API monitor",
  description: "",
  public: true,
  regions: [],
};

function makePage(overrides: Record<string, unknown> = {}) {
  return {
    id: 1,
    title: "Acme",
    description: "",
    slug,
    customDomain: "status.acme.com/en",
    defaultLocale: "en",
    locales: ["en", "pt"],
    accessType: "public",
    status: "degraded",
    whiteLabel: false,
    homepageUrl: null,
    contactUrl: null,
    icon: "",
    statusUpdateTypes: ["email", "rss"],
    configuration: { type: "absolute", value: "requests" },
    openEvents: [
      { id: 7, type: "report", name: "Slow API", status: "degraded" },
    ],
    lastEvents: [
      { id: 7, type: "report" },
      { id: 5, type: "maintenance" },
    ],
    trackers: [
      {
        type: "component",
        component: { ...component, description: "", status: "success" },
      },
    ],
    pageComponents: [component],
    pageComponentGroups: [],
    monitors: [monitor],
    statusReports: [report],
    maintenances: [maintenance],
    readAt: new Date(),
    ...overrides,
  };
}

type Page = ReturnType<typeof makePage>;

/** Renders a screen as the browser at `path` would have it. */
function render(
  path: string,
  screen: ReactNode,
  {
    page = makePage(),
    params = {},
    search = "",
  }: {
    page?: Page;
    params?: Record<string, string>;
    search?: string;
  } = {},
) {
  const queryClient = new QueryClient();
  const trpcClient = createTRPCClient<StatusPageAppRouter>({ links: [] });
  const trpc = createTRPCOptionsProxy<StatusPageAppRouter>({
    client: trpcClient,
    queryClient,
  });
  // fixtures are partial pages, so the keys are widened to skip the data tag
  const seed = (key: readonly unknown[], data: unknown) =>
    queryClient.setQueryData(key, data);
  seed(trpc.statusPage.get.queryKey({ slug }), page);
  seed(
    trpc.statusPage.getUptime.queryKey({
      slug,
      pageComponentIds: ["11"],
      cardType: "requests",
      barType: "absolute",
      days: 45,
    }),
    [
      {
        pageComponentId: 11,
        public: true,
        monitor: { id: monitor.id },
        uptime: "100%",
        data: [
          {
            day: day.toISOString(),
            bar: [],
            card: [],
            events: [
              { id: 7, type: "report", name: "Slow API", from: day, to: day },
              {
                id: 5,
                type: "maintenance",
                name: "Upgrade",
                from: day,
                to: day,
              },
            ],
          },
        ],
      },
    ],
  );
  seed(trpc.statusPage.getMonitors.queryKey({ slug }), [
    { id: monitor.id, data: [{ timestamp: day.getTime(), p75Latency: 120 }] },
  ]);
  seed(trpc.statusPage.getReport.queryKey({ slug, id: 7 }), report);
  seed(trpc.statusPage.getMaintenance.queryKey({ slug, id: 5 }), maintenance);
  seed(
    trpc.statusPage.getSubscriptionByToken.queryKey({ slug, token: "tok" }),
    { email: "jo@acme.com", componentIds: [], unsubscribedAt: null },
  );
  seed(
    trpc.statusPage.getSubscriberByToken.queryKey({
      token: "tok",
      domain: slug,
    }),
    { maskedEmail: "j***@acme.com", pageName: "Acme" },
  );

  navigationState.params = { domain: slug, ...params };
  navigationState.pathname = path;
  // the hook is a test double; its value comes from the function behind it
  pathnamePrefix.value = resolvePathnamePrefix({
    hostname: "status.acme.com",
    pathname: path,
    customDomain: page.customDomain,
    locale: page.defaultLocale,
    defaultLocale: page.defaultLocale,
  });

  return renderToStaticMarkup(
    <NuqsTestingAdapter searchParams={search}>
      <QueryClientProvider client={queryClient}>
        <TRPCProvider trpcClient={trpcClient} queryClient={queryClient}>
          <StatusPageProvider
            defaultBarType="absolute"
            defaultCardType="requests"
            defaultShowUptime
            defaultNumberOfDays={45}
          >
            {screen}
          </StatusPageProvider>
        </TRPCProvider>
      </QueryClientProvider>
    </NuqsTestingAdapter>,
  );
}

/** Where each link of this host leads from `path`, relative ones resolved. */
function links(html: string, path: string) {
  return (
    [...html.matchAll(/\shref="([^"]*)"/g)]
      .map(([, href]) => new URL(href.replaceAll("&amp;", "&"), ORIGIN + path))
      .filter((url) => url.origin === ORIGIN)
      .map((url) => url.pathname)
      // static files are served at the host's root whatever the page's path
      .filter((pathname) => !pathname.startsWith("/assets/"))
  );
}

const underPath = (pathname: string) =>
  pathname === "/en" || pathname.startsWith("/en/");

function expectLinks(path: string, html: string, expected: string[]) {
  const found = links(html, path);
  expect(found.filter((pathname) => !underPath(pathname))).toEqual([]);
  // an empty screen would pass the check above
  expect(found).toEqual(expect.arrayContaining(expected));
}

beforeEach(() => {
  mutation.state = { isSuccess: false, isPending: false, isError: false };
});

describe("every link of a page under a path stays under it", () => {
  it("home, with a report", () => {
    expectLinks("/en", render("/en", <Client />), [
      "/en/events/report/7",
      "/en/feed/rss",
      "/en/events",
    ]);
  });

  it("home, with a maintenance running", () => {
    const page = makePage({
      openEvents: [
        { id: 5, type: "maintenance", name: "Upgrade", status: "info" },
      ],
      maintenances: [{ ...maintenance, to: new Date("2999-01-01T00:00:00Z") }],
    });
    expectLinks("/en", render("/en", <Client />, { page }), [
      "/en/events/maintenance/5",
    ]);
  });

  it("embedded home", () => {
    expectLinks("/en", render("/en", <Client />, { search: "?embed" }), [
      "/en/events/report/7",
      "/en/events/maintenance/5",
      "/en/monitors/3",
      "/en/events",
    ]);
  });

  it("events list, both tabs", () => {
    expectLinks("/en/events", render("/en/events", <EventsPage />), [
      "/en/events/report/7",
    ]);
    expectLinks(
      "/en/events",
      render("/en/events", <EventsPage />, { search: "?tab=maintenances" }),
      ["/en/events/maintenance/5"],
    );
  });

  it("report", () => {
    const path = "/en/events/report/7";
    const html = render(path, <ReportPage />, { params: { id: "7" } });
    expectLinks(path, html, ["/en"]);
  });

  it("maintenance", () => {
    const path = "/en/events/maintenance/5";
    const html = render(path, <MaintenancePage />, { params: { id: "5" } });
    expectLinks(path, html, ["/en"]);
  });

  it("monitors and monitor", () => {
    expectLinks("/en/monitors", render("/en/monitors", <MonitorsPage />), [
      "/en/monitors/3",
    ]);
    const path = "/en/monitors/3";
    const html = render(path, <MonitorPage />, { params: { id: "3" } });
    expectLinks(path, html, ["/en/monitors/"]);
  });

  it("verify, after success", () => {
    mutation.state = { isSuccess: true, data: { email: "jo@acme.com" } };
    const path = "/en/verify/tok";
    const html = render(path, <VerifyPage />, { params: { token: "tok" } });
    expectLinks(path, html, ["/en", "/en/manage/tok"]);
  });

  it("manage", () => {
    const path = "/en/manage/tok";
    const html = render(path, <ManagePage />, { params: { token: "tok" } });
    // the drawn page has no link of its own: the header carries them
    expect(html).toContain("Which notices to get");
    expect(links(html, path)).toEqual([]);
  });

  it("unsubscribe", () => {
    const path = "/en/unsubscribe/tok";
    const html = render(path, <UnsubscribePage />, {
      params: { token: "tok" },
    });
    expectLinks(path, html, ["/en"]);
  });

  it("header", () => {
    expectLinks("/en", render("/en", <Header />), ["/en", "/en/events"]);
  });

  it("footer", () => {
    expectLinks("/en", render("/en", <Footer />), []);
    expectLinks("/en", render("/en", <BoardFooter />), []);
  });
});

function RealPrefix() {
  return <p>[{useRealPrefix()}]</p>;
}

// no effect runs here, so there is no hostname yet: what the server sends
describe("the link prefix in the server render", () => {
  it("is the path of a page under one", () => {
    expect(render("/en", <RealPrefix />)).toBe("<p>[en]</p>");
  });

  it("is empty for the host's own page", () => {
    const page = makePage({ customDomain: "status.acme.com" });
    expect(render("/", <RealPrefix />, { page })).toBe("<p>[]</p>");
  });
});

const SRC = join(import.meta.dirname, "..");

// a root href here is meant, or cannot lead to another page
const ALLOWED: Record<string, { line: string; reason: string }> = {
  "components/nav/header.tsx": {
    line: "href: `/${prefix}`,",
    reason: "the prefix is the page's path",
  },
  "components/common/button/back.tsx": {
    line: 'href = "/",',
    reason: "default only: no screen renders ButtonBack without an href",
  },
};

function sources(dir: string): string[] {
  return readdirSync(join(SRC, dir), { withFileTypes: true }).flatMap(
    (entry) => {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) return sources(path);
      return /(?<!\.test)\.tsx?$/.test(entry.name) ? [path] : [];
    },
  );
}

// a root literal handed to a link, the router, a redirect or the location
const ROOT_LITERALS = [
  /\bhref\s*[=:]\s*\{?\s*["'`]\//g,
  /\b(?:router\.(?:push|replace)|redirect)\(\s*["'`]\//g,
  /\blocation(?:\.href)?\s*=\s*["'`]\//g,
];

describe("source of the page's screens", () => {
  const files = [
    ...sources("app/(status-page)"),
    ...sources("components"),
    "app/not-found.tsx",
    "app/global-error.tsx",
  ].map((path) => ({
    name: relative(SRC, join(SRC, path)),
    text: readFileSync(join(SRC, path), "utf8"),
  }));

  it("sends nobody to a literal root path", () => {
    const found = files.flatMap(({ name, text }) =>
      ROOT_LITERALS.flatMap((pattern) => [...text.matchAll(pattern)])
        // the line the literal starts on: a match may span several
        .map((match) => {
          const before = text.slice(0, match.index + match[0].length);
          return text.split("\n")[before.split("\n").length - 1].trim();
        })
        .filter((line) => ALLOWED[name]?.line !== line)
        .map((line) => `${name}: ${line}`),
    );
    expect(found).toEqual([]);
  });

  it("gives every ButtonBack an href", () => {
    const bare = files.filter(({ text }) => /<ButtonBack\s*\/?>/.test(text));
    expect(bare.map(({ name }) => name)).toEqual([]);
  });
});
