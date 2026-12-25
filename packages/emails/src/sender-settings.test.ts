import "./test-preload.ts";
import { afterEach, describe, expect, test, vi } from "vitest";

import { EmailClient } from "./client";
import * as emails from "./index";
import { delivery, resend } from "./send";
import { accountFrom, alertsFrom, personalFrom, replyTo } from "./sender";
import {
  type EmailSettingName,
  assertEmailSettings,
  dashboardUrl,
  statusPageUrl,
  unlessUnconfigured,
} from "./settings";

const names: EmailSettingName[] = [
  "EMAIL_SUBSCRIBERS_ADDRESS",
  "EMAIL_ALERTS_FROM",
  "EMAIL_ACCOUNT_FROM",
  "EMAIL_PERSONAL_FROM",
  "EMAIL_REPLY_TO",
  "EMAIL_SUPPORT_ADDRESS",
  "EMAIL_FOOTER_NAME",
  "EMAIL_FOOTER_ADDRESS",
  "EMAIL_SITE_URL",
  "EMAIL_STATUS_PAGE_DOMAIN",
  "DASHBOARD_URL",
];

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

function emailClient() {
  const client = new EmailClient({ apiKey: "re_test_123" });
  const send = vi.spyOn(client.client.emails, "send");
  const batch = vi.spyOn(client.client.batch, "send");
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});
  return { client, send, batch, logged };
}

const subscription = {
  to: "visitor@example.com",
  token: "t",
  page: "Acme",
  pageSlug: "acme",
  link: "https://status.example.com/verify/t",
};

const update = {
  pageTitle: "Acme",
  pageSlug: "acme",
  reportTitle: "API unavailable",
  status: "monitoring" as const,
  date: "2026-09-18T12:37:00Z",
  message: "We are on it.",
  pageComponents: ["API"],
  subscribers: [{ email: "visitor@example.com", token: "t" }],
};

describe("e-mail settings", () => {
  test("are read from the environment when used", () => {
    expect(alertsFrom()).toBe("Alerts <alerts@example.com>");
    expect(accountFrom()).toBe("Accounts <accounts@example.com>");
    expect(personalFrom()).toBe("Team <team@example.com>");
    expect(replyTo()).toBe("replies@example.com");
    expect(dashboardUrl("/monitors")).toBe("https://app.example.com/monitors");
    vi.stubEnv("DASHBOARD_URL", "https://app.example.com/");
    expect(dashboardUrl("/monitors")).toBe("https://app.example.com/monitors");
  });

  test("a status page without a domain of its own is a subdomain", () => {
    expect(statusPageUrl({ pageSlug: "acme" })).toBe(
      "https://acme.example.com",
    );
    vi.stubEnv("EMAIL_STATUS_PAGE_DOMAIN", "");
    expect(
      statusPageUrl({
        pageSlug: "acme",
        customDomain: "status.acme.example.com",
      }),
    ).toBe("https://status.acme.example.com");
    expect(
      statusPageUrl({
        pageSlug: "acme-en",
        customDomain: "status.acme.example.com/en",
      }),
    ).toBe("https://status.acme.example.com/en");
  });

  test.each(names)("a missing %s is named by the start check", (name) => {
    vi.stubEnv(name, "");
    expect(() => assertEmailSettings()).toThrow(
      `Missing or invalid e-mail setting: ${name}`,
    );
  });

  test("the start check names every setting at fault", () => {
    vi.stubEnv("EMAIL_REPLY_TO", "");
    vi.stubEnv("EMAIL_SITE_URL", "www.example.com");
    expect(() => assertEmailSettings()).toThrow(
      "Missing or invalid e-mail setting: EMAIL_REPLY_TO, EMAIL_SITE_URL",
    );
  });

  test.each([
    ["EMAIL_SUBSCRIBERS_ADDRESS", "Name <updates@example.com>"],
    ["EMAIL_ALERTS_FROM", "alerts"],
    ["EMAIL_ACCOUNT_FROM", "a@example.com\r\nBcc: b@example.com"],
    ["EMAIL_PERSONAL_FROM", "Team <team@example.com> extra"],
    ["EMAIL_FOOTER_NAME", "   "],
    ["EMAIL_FOOTER_ADDRESS", "1 Example Street\nBcc: b@example.com"],
    ["EMAIL_STATUS_PAGE_DOMAIN", "https://example.com"],
    ["DASHBOARD_URL", "javascript:alert(1)"],
  ] as const)("an invalid %s is refused", (name, value) => {
    vi.stubEnv(name, value);
    expect(() => assertEmailSettings()).toThrow(name);
  });
});

describe("an e-mail that needs a missing setting", () => {
  test.each([
    "EMAIL_SUBSCRIBERS_ADDRESS",
    "EMAIL_FOOTER_NAME",
    "EMAIL_FOOTER_ADDRESS",
    "EMAIL_SUPPORT_ADDRESS",
  ] as const)("to a subscriber is not sent and logs %s", async (name) => {
    vi.stubEnv(name, "");
    const { client, send, batch, logged } = emailClient();
    vi.spyOn(console, "log").mockImplementation(() => {});

    await unlessUnconfigured(() => client.sendPageSubscription(subscription))();
    await client.sendPageUpdate(update);
    const result = await client.sendPageUpdateBatch({
      ...update,
      idempotencyKey: "k",
    });

    expect(send).not.toHaveBeenCalled();
    expect(batch).not.toHaveBeenCalled();
    expect(result).toEqual({
      ok: false,
      code: "missing_setting",
      retryable: true,
    });
    expect(logged.mock.calls).toHaveLength(3);
    for (const call of logged.mock.calls) {
      expect(call.map(String).join(" ")).toContain(name);
    }
  });

  test("lets its caller go on, and only for a setting", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("EMAIL_ACCOUNT_FROM", "");
    const send = unlessUnconfigured(async () => accountFrom());
    await expect(send()).resolves.toBeUndefined();
    expect(logged).toHaveBeenCalledWith(
      "E-mail not sent. Missing or invalid e-mail setting: EMAIL_ACCOUNT_FROM",
    );

    const failing = unlessUnconfigured(async () => {
      throw new Error("resend down");
    });
    await expect(failing()).rejects.toThrow("resend down");
  });

  test("is skipped when the sender or a template is what needs it", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(delivery, "enabled").mockImplementation(() => true);
    const send = vi.spyOn(resend.emails, "send");

    vi.stubEnv("DASHBOARD_URL", "");
    await emails.sendIncidentCommander({
      to: "commander@example.com",
      incidentTitle: "Checkout is failing",
      severity: "critical",
      workspaceName: "Acme",
      assignedBy: "Sam",
      url: "https://app.example.com/incidents/1",
    });
    vi.stubEnv("EMAIL_FOOTER_NAME", "");
    await emails.sendMemberRemoved({
      to: ["member@example.com"],
      workspaceName: "Acme",
      reason: "manual",
      owners: [],
    });

    expect(send).not.toHaveBeenCalled();
    expect(logged.mock.calls.map(String)).toEqual([
      "E-mail not sent. Missing or invalid e-mail setting: DASHBOARD_URL",
      "E-mail not sent. Missing or invalid e-mail setting: EMAIL_FOOTER_NAME",
    ]);
  });

  test.each([
    ["the sender", "EMAIL_ACCOUNT_FROM"],
    ["the template", "DASHBOARD_URL"],
  ] as const)(
    "fails the trial notice when %s needs it, so that its webhook is delivered again",
    async (_label, name) => {
      vi.spyOn(delivery, "enabled").mockImplementation(() => true);
      const post = vi.spyOn(resend, "post");
      vi.stubEnv(name, "");

      await expect(
        emails.sendTrialEnding({
          workspaceSlug: "acme",
          plan: "team",
          trialEnd: new Date("2026-09-25T00:00:00Z"),
          trimAt: new Date("2026-10-09T00:00:00Z"),
          loss: {
            monitorsDeactivated: 0,
            pagesDeleted: [],
            keptPageTitle: "Acme",
            notificationsDeleted: 0,
            invitationsDeleted: 0,
            membersRemoved: 0,
            customDomains: [],
            sso: false,
          },
          hasPaymentMethod: false,
          to: ["owner@example.com"],
          eventId: "evt_1",
        }),
      ).rejects.toThrow(`Missing or invalid e-mail setting: ${name}`);
      expect(post).not.toHaveBeenCalled();
    },
  );
});
