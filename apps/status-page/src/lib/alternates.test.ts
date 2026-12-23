import { describe, expect, test } from "vitest";

import { pageLanguages, statusPageAlternates } from "./alternates";

describe("statusPageAlternates", () => {
  test("subdomain, no path → overview", () => {
    expect(statusPageAlternates({ slug: "acme" })).toEqual({
      canonical: "https://acme.openstatus.dev",
      types: {
        "text/markdown": "https://acme.openstatus.dev/.md",
        "application/json":
          "https://acme.openstatus.dev/api/status/summary.json",
      },
    });
  });

  test("custom domain wins over subdomain", () => {
    expect(
      statusPageAlternates({ slug: "acme", customDomain: "status.acme.com" }),
    ).toEqual({
      canonical: "https://status.acme.com",
      types: {
        "text/markdown": "https://status.acme.com/.md",
        "application/json": "https://status.acme.com/api/status/summary.json",
      },
    });
  });

  test("a page under a path keeps it in every address", () => {
    expect(
      statusPageAlternates({
        slug: "acme-en",
        customDomain: "status.acme.com/en",
      }),
    ).toEqual({
      canonical: "https://status.acme.com/en",
      types: {
        "text/markdown": "https://status.acme.com/en/.md",
        "application/json":
          "https://status.acme.com/en/api/status/summary.json",
      },
    });
  });

  test("null customDomain falls back to subdomain", () => {
    expect(statusPageAlternates({ slug: "acme", customDomain: null })).toEqual({
      canonical: "https://acme.openstatus.dev",
      types: {
        "text/markdown": "https://acme.openstatus.dev/.md",
        "application/json":
          "https://acme.openstatus.dev/api/status/summary.json",
      },
    });
  });

  test.each([
    [null, "https://acme.openstatus.dev"],
    ["status.acme.com", "https://status.acme.com"],
    ["status.acme.com/en", "https://status.acme.com/en"],
  ])("a route under %s declares its own address", (customDomain, base) => {
    expect(
      statusPageAlternates({
        slug: "acme",
        customDomain,
        path: "/events/report/7",
      }),
    ).toEqual({
      canonical: `${base}/events/report/7`,
      types: {
        "text/markdown": `${base}/events/report/7.md`,
        // the page has one summary, whichever route links to it
        "application/json": `${base}/api/status/summary.json`,
      },
    });
  });
});

describe("pageLanguages", () => {
  const hostPage = (customDomain: string, defaultLocale: string) => ({
    slug: customDomain.replace(/\W/g, "-"),
    customDomain,
    defaultLocale,
    workspaceId: 1,
    accessType: "public",
    allowIndex: true,
  });
  const root = hostPage("status.acme.com", "pt");
  const english = hostPage("status.acme.com/en", "en");
  const french = hostPage("status.acme.com/fr", "fr");
  const languages = (
    { slug }: { slug: string },
    hostPages: (typeof root)[],
    path = "",
  ) => pageLanguages({ slug, path, hostPages });

  test("each page names itself, the others and the host's page", () => {
    const expected = {
      pt: "https://status.acme.com/events",
      en: "https://status.acme.com/en/events",
      fr: "https://status.acme.com/fr/events",
      "x-default": "https://status.acme.com/events",
    };
    const pages = [root, english, french];
    for (const page of pages) {
      expect(languages(page, pages, "/events")).toEqual(expected);
    }
  });

  test("a page with no translation has none", () => {
    expect(languages(root, [root])).toBeUndefined();
    expect(languages(root, [])).toBeUndefined();
  });

  test("without a page at the host there is no x-default", () => {
    expect(languages(english, [english, french])).toEqual({
      en: "https://status.acme.com/en",
      fr: "https://status.acme.com/fr",
    });
  });

  test.each([
    ["gated", { accessType: "password" }],
    ["unindexed", { allowIndex: false }],
    ["another workspace's", { workspaceId: 2 }],
    ["same-language", { defaultLocale: "pt" }],
  ])("a %s page is left out, on both sides", (_, overrides) => {
    const other = { ...english, ...overrides };
    expect(languages(root, [root, other])).toBeUndefined();
    expect(languages(other, [root, other])).toBeUndefined();
  });
});
