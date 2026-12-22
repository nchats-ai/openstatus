import "./test-preload.ts";
import { afterEach, describe, expect, test, vi } from "vitest";

const names = [
  "EMAIL_SUBSCRIBERS_ADDRESS",
  "EMAIL_ALERTS_FROM",
  "EMAIL_ACCOUNT_FROM",
  "EMAIL_PERSONAL_FROM",
] as const;

async function senders(
  settings: Partial<Record<(typeof names)[number], string>> = {},
) {
  for (const name of names) vi.stubEnv(name, settings[name] ?? "");
  // the settings are read once, when the module is first loaded
  vi.resetModules();
  return import("./sender");
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("sender settings", () => {
  test("keeps the openstatus.dev senders when nothing is set", async () => {
    const sender = await senders();
    expect(sender.statusPageFrom("Acme")).toBe(
      '"Acme" <notifications@subscribers.openstatus.dev>',
    );
    expect(sender.alertsFrom()).toBe(
      "openstatus <notifications@notifications.openstatus.dev>",
    );
    expect(sender.accountFrom()).toBe(
      "openstatus <notifications@mail.openstatus.dev>",
    );
    expect(sender.personalFrom("Someone <someone@openstatus.dev>")).toBe(
      "Someone <someone@openstatus.dev>",
    );
  });

  test("uses each configured sender", async () => {
    const sender = await senders({
      EMAIL_SUBSCRIBERS_ADDRESS: "updates@example.com",
      EMAIL_ALERTS_FROM: "Alerts <alerts@example.com>",
      EMAIL_ACCOUNT_FROM: "login@example.com",
      EMAIL_PERSONAL_FROM: "Team <team@example.com>",
    });
    expect(sender.alertsFrom()).toBe("Alerts <alerts@example.com>");
    expect(sender.accountFrom()).toBe("login@example.com");
    expect(sender.personalFrom("Someone <someone@openstatus.dev>")).toBe(
      "Team <team@example.com>",
    );
  });

  test("still cleans the page title in front of a configured address", async () => {
    const sender = await senders({
      EMAIL_SUBSCRIBERS_ADDRESS: "updates@example.com",
    });
    expect(sender.statusPageFrom('a@b.com "<x>"\r\nBcc: y')).toBe(
      '"a b.com x Bcc: y" <updates@example.com>',
    );
  });

  test("sends a subscriber e-mail from the configured address", async () => {
    await senders({ EMAIL_SUBSCRIBERS_ADDRESS: "updates@example.com" });
    const { EmailClient } = await import("./client");
    const client = new EmailClient({ apiKey: "re_test_123" });
    const send = vi
      .spyOn(client.client.emails, "send")
      .mockResolvedValue({ data: { id: "1" }, error: null, headers: null });
    vi.spyOn(console, "log").mockImplementation(() => {});

    await client.sendPageSubscription({
      to: "visitor@example.com",
      page: "Acme",
      link: "https://status.example.com/verify/t",
    });

    expect(send.mock.calls[0]?.[0].from).toBe('"Acme" <updates@example.com>');
  });

  test.each([
    ["EMAIL_SUBSCRIBERS_ADDRESS", "Name <updates@example.com>"],
    ["EMAIL_ALERTS_FROM", "alerts"],
    ["EMAIL_ACCOUNT_FROM", "a@example.com\r\nBcc: b@example.com"],
    ["EMAIL_PERSONAL_FROM", "Team <team@example.com> extra"],
  ] as const)("refuses an invalid %s", async (name, value) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(senders({ [name]: value })).rejects.toThrow();
  });
});
