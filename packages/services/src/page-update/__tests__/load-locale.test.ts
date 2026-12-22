import { describe, expect, test, vi } from "vitest";

import { loadPageUpdateDeliveries } from "../load";

// No database: the reads this claim makes are answered here.
vi.mock("@openstatus/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@openstatus/db")>()),
  db: {
    query: {
      statusReportUpdate: { findMany: async () => [] },
      pageSubscriber: {
        findMany: async () => [
          {
            id: 7,
            pageId: 3,
            channelType: "email",
            email: "visitor@example.com",
            token: "token",
            page: {
              id: 3,
              title: "Acme",
              slug: "acme",
              customDomain: null,
              defaultLocale: "pt",
            },
            components: [],
          },
        ],
      },
    },
  },
}));

describe("loadPageUpdateDeliveries", () => {
  test("carries the page's default language to the subscriber", async () => {
    const { subscribers } = await loadPageUpdateDeliveries({
      rows: [
        {
          subjectKey: "key",
          createdAt: 0,
          payload: {
            type: "status_report_update",
            updateId: 1,
            subscriberId: 7,
          },
        },
      ],
    });

    expect(subscribers.get(7)?.pageLocale).toBe("pt");
  });
});
