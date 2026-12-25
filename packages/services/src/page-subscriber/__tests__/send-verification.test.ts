import { db, eq } from "@openstatus/db";
import { page as statusPage } from "@openstatus/db/src/schema";
import {
  createPage,
  createPageComponent,
  createTestWorkspace,
} from "@openstatus/db/src/test/factories";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { InternalServiceError } from "../../errors";
import { sendSubscriberVerification } from "../send-verification";

const { sendVerification, getChannel } = vi.hoisted(() => {
  const sendVerification = vi.fn(async () => {});
  return {
    sendVerification,
    getChannel: vi.fn((_: string) => ({ sendVerification }) as unknown),
  };
});

vi.mock("@openstatus/subscriptions", () => ({ getChannel }));

const pending = {
  id: 7,
  pageId: 3,
  pageName: "Acme",
  pageSlug: "acme",
  customDomain: null,
  email: "jane@acme.com",
  token: "tok-123",
  acceptedAt: null,
  createdAt: null,
  expiresAt: null,
  componentIds: [],
};

beforeEach(() => {
  sendVerification.mockClear();
  getChannel.mockClear();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("sendSubscriberVerification", () => {
  test.each([
    ["a sign-up just made", 0, 7],
    ["one three days from its end", 27, 3],
  ])("says how long the link of %s works", async (_, age, term) => {
    const DAY_MS = 24 * 60 * 60 * 1000;
    const sentAt = Date.parse("2030-03-01T00:00:00Z");

    await sendSubscriberVerification({
      subscriber: {
        ...pending,
        createdAt: new Date(sentAt - age * DAY_MS),
        expiresAt: new Date(sentAt + 7 * DAY_MS),
      },
    });

    expect(sendVerification).toHaveBeenCalledWith(
      expect.objectContaining({ linkTermMs: term * DAY_MS }),
      expect.any(String),
    );
  });

  test("emails the link on the configured subdomain", async () => {
    await sendSubscriberVerification({ subscriber: pending });
    expect(getChannel).toHaveBeenCalledWith("email");
    expect(sendVerification).toHaveBeenCalledWith(
      {
        id: 7,
        pageId: 3,
        pageName: "Acme",
        pageSlug: "acme",
        customDomain: null,
        componentIds: [],
        componentNames: [],
        channelType: "email",
        email: "jane@acme.com",
        token: "tok-123",
      },
      "https://acme.example.com/verify/tok-123",
    );
  });

  test("names the chosen services as the page orders them", async () => {
    const { workspace } = await createTestWorkspace();
    const page = await createPage(workspace.id);
    const api = await createPageComponent(workspace.id, page.id, {
      name: "API",
      order: 1,
    });
    const web = await createPageComponent(workspace.id, page.id, {
      name: "Web app",
      order: 0,
    });
    // as far up the page as "API": the one made first goes first
    const mail = await createPageComponent(workspace.id, page.id, {
      name: "Mail",
      order: 1,
    });
    await createPageComponent(workspace.id, page.id, { name: "Database" });

    await sendSubscriberVerification({
      subscriber: {
        ...pending,
        pageId: page.id,
        componentIds: [mail.id, api.id, web.id],
      },
    });

    expect(sendVerification).toHaveBeenCalledWith(
      expect.objectContaining({ componentNames: ["Web app", "API", "Mail"] }),
      expect.any(String),
    );
    await db.delete(statusPage).where(eq(statusPage.id, page.id));
  });

  test("uses the custom domain when the page has one", async () => {
    await sendSubscriberVerification({
      subscriber: { ...pending, customDomain: "status.acme.com" },
    });
    expect(sendVerification.mock.calls[0]?.[1]).toBe(
      "https://status.acme.com/verify/tok-123",
    );
  });

  test("an empty custom domain falls back to the subdomain", async () => {
    await sendSubscriberVerification({
      subscriber: { ...pending, customDomain: "" },
    });
    expect(sendVerification.mock.calls[0]?.[1]).toBe(
      "https://acme.example.com/verify/tok-123",
    );
  });

  test("sends nothing and names the setting when the pages' domain is missing", async () => {
    vi.stubEnv("EMAIL_STATUS_PAGE_DOMAIN", "");
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    await sendSubscriberVerification({ subscriber: pending });
    expect(sendVerification).not.toHaveBeenCalled();
    expect(logged).toHaveBeenCalledWith(
      "E-mail not sent. Missing or invalid e-mail setting: EMAIL_STATUS_PAGE_DOMAIN",
    );
  });

  test.each([
    ["a verified subscriber", { acceptedAt: new Date() }],
    ["a subscriber without a token", { token: null }],
    ["a subscriber without an email", { email: "" }],
  ])("sends nothing for %s", async (_label, patch) => {
    await sendSubscriberVerification({ subscriber: { ...pending, ...patch } });
    expect(sendVerification).not.toHaveBeenCalled();
  });

  test("throws an internal error when the email channel is missing", async () => {
    getChannel.mockReturnValueOnce(undefined);
    await expect(
      sendSubscriberVerification({ subscriber: pending }),
    ).rejects.toBeInstanceOf(InternalServiceError);
  });

  test("throws an internal error when the channel cannot send verifications", async () => {
    getChannel.mockReturnValueOnce({});
    await expect(
      sendSubscriberVerification({ subscriber: pending }),
    ).rejects.toBeInstanceOf(InternalServiceError);
  });

  test("propagates a send failure to the caller", async () => {
    sendVerification.mockRejectedValueOnce(new Error("resend down"));
    await expect(
      sendSubscriberVerification({ subscriber: pending }),
    ).rejects.toThrow("resend down");
  });
});
