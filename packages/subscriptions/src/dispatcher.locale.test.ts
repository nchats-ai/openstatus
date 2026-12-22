import "./test-preload.ts";
import { EmailClient } from "@openstatus/emails";
import { describe, expect, test, vi } from "vitest";

import { dispatchPageUpdate } from "./dispatcher";

// No database: the dispatcher's two reads, of the page and of its subscribers,
// are answered here.
vi.mock("@openstatus/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@openstatus/db")>()),
  db: {
    select: () => ({
      from: () => ({
        where: () => ({
          get: async () => ({
            id: 1,
            name: "Acme",
            slug: "acme",
            customDomain: null,
            defaultLocale: "pt",
          }),
        }),
      }),
    }),
    query: {
      pageSubscriber: {
        findMany: async () => [
          {
            id: 1,
            pageId: 1,
            channelType: "email",
            email: "visitor@example.com",
            token: "token",
            components: [],
          },
        ],
      },
    },
  },
}));

describe("dispatchPageUpdate", () => {
  test("writes the e-mail in the page's default language", async () => {
    const send = vi
      .spyOn(EmailClient.prototype, "sendPageUpdate")
      .mockResolvedValue(undefined);
    vi.spyOn(console, "log").mockImplementation(() => {});

    await dispatchPageUpdate({
      id: 1,
      pageId: 1,
      title: "Outage",
      status: "investigating",
      message: "Looking.",
      pageComponentIds: [],
      pageComponents: [],
      date: "2026-04-21T09:59:58Z",
    });

    expect(send.mock.calls[0]?.[0].locale).toBe("pt");
  });
});
