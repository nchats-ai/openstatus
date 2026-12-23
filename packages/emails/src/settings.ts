import { z } from "zod";

/**
 * Who an e-mail comes from and where its links lead. Every setting is required
 * and none has a built-in value: an e-mail that needs a missing one is not
 * sent. They are read when an e-mail is built, never when this module is
 * imported, so the Next.js apps build without them.
 */

const isOneLine = (value: string) => !/\p{Cc}/u.test(value);

/** `address@example.com` or `Name <address@example.com>`, one line. */
const mailbox = z.string().refine(
  (value) => {
    if (!isOneLine(value)) return false;
    const named = /^[^<>@]*<([^<>]*)>$/.exec(value);
    return z.email().safeParse(named ? named[1] : value).success;
  },
  { message: "Expected `address@domain` or `Name <address@domain>`" },
);
const line = z
  .string()
  .refine((value) => value.trim() !== "" && isOneLine(value), {
    message: "Expected one line of text",
  });
const webUrl = z.url({ protocol: /^https?$/ });
const domainName = z
  .string()
  .regex(/^([a-z0-9-]+\.)+[a-z]{2,}$/i, "Expected a domain name");

const settings = {
  EMAIL_SUBSCRIBERS_ADDRESS: z.email(),
  EMAIL_ALERTS_FROM: mailbox,
  EMAIL_ACCOUNT_FROM: mailbox,
  EMAIL_PERSONAL_FROM: mailbox,
  EMAIL_REPLY_TO: mailbox,
  EMAIL_SUPPORT_ADDRESS: z.email(),
  EMAIL_FOOTER_NAME: line,
  EMAIL_FOOTER_ADDRESS: line,
  EMAIL_SITE_URL: webUrl,
  EMAIL_STATUS_PAGE_DOMAIN: domainName,
  DASHBOARD_URL: webUrl,
};

export type EmailSettingName = keyof typeof settings;

const settingNames = Object.keys(settings) as EmailSettingName[];

/** Names the settings at fault, never their values. */
export class EmailSettingError extends Error {
  override name = "EmailSettingError";

  constructor(names: EmailSettingName[]) {
    super(`Missing or invalid e-mail setting: ${names.join(", ")}`);
  }
}

function read(name: EmailSettingName) {
  return settings[name].safeParse(process.env[name]);
}

export function emailSetting(name: EmailSettingName): string {
  const result = read(name);
  if (!result.success) throw new EmailSettingError([name]);
  return result.data;
}

/** For the services that run all the time: call it at start. */
export function assertEmailSettings(names = settingNames) {
  const faulty = names.filter((name) => !read(name).success);
  if (faulty.length > 0) throw new EmailSettingError(faulty);
}

/** Logs a setting error and returns; any other error is thrown on. */
export function logEmailSettingError(error: unknown) {
  if (!(error instanceof EmailSettingError)) throw error;
  console.error(`E-mail not sent. ${error.message}`);
}

/** A send that, for lack of a setting, logs it instead of failing its caller. */
export function unlessUnconfigured<A extends unknown[], R>(
  send: (...args: A) => Promise<R>,
) {
  return async (...args: A): Promise<R | undefined> => {
    try {
      return await send(...args);
    } catch (error) {
      logEmailSettingError(error);
    }
  };
}

/** A link into the dashboard. */
export function dashboardUrl(path = "") {
  const base = emailSetting("DASHBOARD_URL");
  return `${base.endsWith("/") ? base.slice(0, -1) : base}${path}`;
}

type PageAddress = {
  pageSlug: string;
  customDomain?: string | null;
};

/** A status page's address: its own domain, else a subdomain of ours. */
export function statusPageUrl(page: PageAddress) {
  const address =
    page.customDomain ||
    `${page.pageSlug}.${emailSetting("EMAIL_STATUS_PAGE_DOMAIN")}`;
  return `https://${address}`;
}

/**
 * The headers with which a mail service ends one subscription (RFC 8058). The
 * status-page app answers the address at the root of the page's host, also for
 * a page under a path of it. None for a domain that is not one: `>` in it would
 * end the address and let another follow, `@` would name another host.
 */
export function oneClickUnsubscribeHeaders(
  page: PageAddress,
  token: string,
): Record<string, string> {
  const [, , host] = statusPageUrl(page).split("/");
  if (!/^[a-z0-9.-]+(:\d+)?$/i.test(host)) return {};
  return {
    "List-Unsubscribe": `<https://${host}/api/unsubscribe/${token}>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  };
}
