import type { Page } from "@openstatus/db/src/schema";
import { describe, expect, test } from "vitest";

import { resolvePathnamePrefix } from "@/lib/resolve-pathname-prefix";
import { type ResolvedRoute, resolveRoute } from "@/lib/resolve-route";

import { applyMountedPage, mountedStatusApiPath } from "./apply-mounted-page";
import { buildExternalPath } from "./build-external-path";
import { resolveEmailDomainAction } from "./resolve-email-domain-action";
import { resolveIpRestrictionAction } from "./resolve-ip-restriction-action";
import { resolveLocaleAction } from "./resolve-locale-action";
import { resolvePasswordAction } from "./resolve-password-action";

const ORIGIN = "https://status.acme.com";
const page = { slug: "acme-en", defaultLocale: "en" as Page["defaultLocale"] };

function initial(pathname: string): ResolvedRoute {
  const route = resolveRoute({
    host: "status.acme.com",
    urlHost: "status.acme.com",
    pathname,
  });
  if (!route) throw new Error("route did not resolve");
  return route;
}

const mounted = (pathname: string) => applyMountedPage(initial(pathname), page);

describe("applyMountedPage", () => {
  test("the path segment is the page, the rest is its own", () => {
    expect(mounted("/en/events/report/1")).toEqual({
      type: "hostname",
      prefix: "acme-en",
      locale: "en",
      localeExplicit: false,
      mountPath: "en",
      rewritePath: "/acme-en/en/events/report/1",
    });
    expect(mounted("/en").rewritePath).toBe("/acme-en/en");
  });

  test("the page speaks its default locale, whatever its path", () => {
    const route = applyMountedPage(initial("/en/events"), {
      slug: "acme-en",
      defaultLocale: "pt",
    });
    expect(route.locale).toBe("pt");
    expect(route.rewritePath).toBe("/acme-en/pt/events");
    expect(route.mountPath).toBe("en");
  });
});

describe("mountedStatusApiPath", () => {
  test("maps one status file to the status route", () => {
    expect(mountedStatusApiPath(mounted("/en/api/status/summary.json"))).toBe(
      "/api/status/en/summary.json",
    );
  });

  test.each([
    "/en/api",
    "/en/api/status",
    "/en/api/status/a/summary.json",
    "/en/api/health",
    "/en/api/trpc/lambda/statusPage.get",
    "/en/api/auth/session",
    "/en/api/v2/summary.json",
    "/en/events",
  ])("%s is not mapped", (pathname) => {
    expect(mountedStatusApiPath(mounted(pathname))).toBeNull();
  });

  test("nothing is mapped for a page without a path", () => {
    expect(
      mountedStatusApiPath(initial("/en/api/status/summary.json")),
    ).toBeNull();
  });
});

describe("external paths", () => {
  test("carry the page's path", () => {
    expect(buildExternalPath(mounted("/en"), "")).toBe("/en");
    expect(buildExternalPath(mounted("/en"), "/login")).toBe("/en/login");
    expect(buildExternalPath(initial("/en"), "/login")).toBe("/login");
  });

  test("no locale redirect for a page under a path", () => {
    expect(
      resolveLocaleAction({
        route: mounted("/en"),
        page: { locales: ["pt"], defaultLocale: "en" },
        requestUrl: `${ORIGIN}/en`,
      }),
    ).toBeNull();
  });

  test("the browser prefix is the path, on the address's host only", () => {
    const input = {
      hostname: "status.acme.com",
      pathname: "/en/events",
      customDomain: "status.acme.com/en",
      locale: "en",
      defaultLocale: "en",
    };
    expect(resolvePathnamePrefix(input)).toBe("en");
    expect(resolvePathnamePrefix({ ...input, locale: "pt" })).toBe("en");
    expect(
      resolvePathnamePrefix({ ...input, hostname: "acme-en.openstatus.dev" }),
    ).toBe("");
  });
});

describe("password gate under a path", () => {
  const gated = {
    slug: "acme-en",
    accessType: "password" as const,
    password: "s3cret",
    customDomain: "status.acme.com/en",
  };
  const base = {
    page: gated,
    host: "status.acme.com",
    cookiePassword: undefined,
    queryPassword: null,
    redirectParam: null,
    origin: ORIGIN,
  };

  test.each([
    [true, "/en/login?redirect=%2Fen%2Fevents"],
    [false, "/en/login?redirect=%2Fen%2Fevents"],
  ])("gate in (self hosted: %s)", (isSelfHosted, target) => {
    const action = resolvePasswordAction({
      ...base,
      isSelfHosted,
      route: mounted("/en/events"),
      pathname: "/en/events",
    });
    expect(action?.url?.href).toBe(`${ORIGIN}${target}`);
  });

  test.each([true, false])("gate out (self hosted: %s)", (isSelfHosted) => {
    const out = (redirectParam: string | null) =>
      resolvePasswordAction({
        ...base,
        isSelfHosted,
        redirectParam,
        cookiePassword: "s3cret",
        route: mounted("/en/login"),
        pathname: "/en/login",
      })?.url?.href;
    expect(out(null)).toBe(`${ORIGIN}/en`);
    expect(out("/en/events")).toBe(`${ORIGIN}/en/events`);
  });
});

describe("e-mail domain and IP gates under a path", () => {
  const byEmail = {
    accessType: "email-domain" as const,
    authEmailDomains: ["acme.com"],
  };
  const byIp = {
    accessType: "ip-restriction" as const,
    allowedIpRanges: ["10.0.0.0/8"],
  };

  test("e-mail domain", () => {
    const run = (pathname: string, authEmail: string | null) =>
      resolveEmailDomainAction({
        route: mounted(pathname),
        page: byEmail,
        pathname,
        authEmail,
        redirectParam: null,
        origin: ORIGIN,
      })?.url?.href;
    expect(run("/en", null)).toBe(`${ORIGIN}/en/login`);
    expect(run("/en/login", "jo@acme.com")).toBe(`${ORIGIN}/en`);
  });

  test("IP restriction", () => {
    const run = (pathname: string, clientIp: string) =>
      resolveIpRestrictionAction({
        route: mounted(pathname),
        page: byIp,
        pathname,
        clientIp,
        origin: ORIGIN,
      })?.url?.href;
    expect(run("/en", "8.8.8.8")).toBe(`${ORIGIN}/en/restricted`);
    expect(run("/en/restricted", "10.0.0.1")).toBe(`${ORIGIN}/en`);
  });
});
