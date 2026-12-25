// Each screen names itself in the browser's tab; the page's layout appends its
// own title.
import { describe, expect, test, vi } from "vitest";

import { generateMetadata as notFoundMetadata } from "@/app/(status-page)/[domain]/[locale]/(public)/[...rest]/layout";
import { generateMetadata as historyMetadata } from "@/app/(status-page)/[domain]/[locale]/(public)/events/(list)/layout";
import { generateMetadata as maintenanceMetadata } from "@/app/(status-page)/[domain]/[locale]/(public)/events/(view)/maintenance/[id]/layout";
import { generateMetadata as reportMetadata } from "@/app/(status-page)/[domain]/[locale]/(public)/events/(view)/report/[id]/layout";
import { generateMetadata as manageMetadata } from "@/app/(status-page)/[domain]/[locale]/(public)/manage/[token]/layout";
import { generateMetadata as monitorMetadata } from "@/app/(status-page)/[domain]/[locale]/(public)/monitors/[id]/layout";
import { generateMetadata as unsubscribeMetadata } from "@/app/(status-page)/[domain]/[locale]/(public)/unsubscribe/[token]/layout";
import { generateMetadata as verifyMetadata } from "@/app/(status-page)/[domain]/[locale]/(public)/verify/[token]/layout";

const events = vi.hoisted(
  () =>
    ({
      "getReport 7": { title: "Slow API" },
      "getMaintenance 5": { title: "Database upgrade" },
      "getReport 9": null,
      "getMaintenance 9": null,
    }) as Record<string, { title: string } | null>,
);

vi.mock("next-intl/server", () => ({
  getExtracted: async () => (message: string) => message,
}));

vi.mock("@/lib/alternates-metadata", () => ({
  statusPageAlternatesMetadata: async () => ({}),
}));

vi.mock("@/lib/trpc/server", () => {
  const procedure = (name: string) => ({
    queryOptions: ({ id }: { id: number }) => ({ queryKey: `${name} ${id}` }),
  });
  return {
    trpc: {
      statusPage: {
        getReport: procedure("getReport"),
        getMaintenance: procedure("getMaintenance"),
        get: { queryOptions: () => ({}) },
      },
    },
    getQueryClient: () => ({
      prefetchQuery: async () => {},
      fetchQuery: async () => ({ monitors: [{ id: 3, public: true }] }),
      getQueryData: (key: string) => events[key],
    }),
    HydrateClient: () => null,
  };
});

const params = (id: string) =>
  Promise.resolve({ id, domain: "acme", locale: "en" as const });

describe("the browser title", () => {
  test("of the history", async () => {
    expect((await historyMetadata({ params: params("") })).title).toBe(
      "History",
    );
  });

  test.each([
    ["the 404", notFoundMetadata, "Page not found"],
    ["managing a subscription", manageMetadata, "Manage subscription"],
    ["unsubscribing", unsubscribeMetadata, "Unsubscribe"],
    ["confirming a subscription", verifyMetadata, "Confirm subscription"],
  ])("of %s", async (_, metadata, title) => {
    expect((await metadata({ params: params("") })).title).toBe(title);
  });

  test("of an event is its own", async () => {
    expect((await reportMetadata({ params: params("7") })).title).toBe(
      "Slow API",
    );
    expect((await maintenanceMetadata({ params: params("5") })).title).toBe(
      "Database upgrade",
    );
  });

  test.each([
    ["report", reportMetadata, "9"],
    ["report", reportMetadata, "not-an-id"],
    ["maintenance", maintenanceMetadata, "9"],
    ["maintenance", maintenanceMetadata, "not-an-id"],
  ])("of a %s that does not exist", async (_, metadata, id) => {
    expect((await metadata({ params: params(id) })).title).toBe(
      "Page not found",
    );
  });

  test("of a monitor the page does not show", async () => {
    for (const id of ["4", "not-an-id"]) {
      expect((await monitorMetadata({ params: params(id) })).title).toBe(
        "Monitor not found",
      );
    }
    expect(await monitorMetadata({ params: params("3") })).not.toHaveProperty(
      "title",
    );
  });

  test("of an event that could not be read is left to the page", async () => {
    expect(await reportMetadata({ params: params("8") })).not.toHaveProperty(
      "title",
    );
  });
});
