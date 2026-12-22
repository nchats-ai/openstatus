import { env } from "./env";

const SUBSCRIBERS_ADDRESS = "notifications@subscribers.openstatus.dev";
const ALERTS_FROM = "openstatus <notifications@notifications.openstatus.dev>";
const ACCOUNT_FROM = "openstatus <notifications@mail.openstatus.dev>";
const MAX_DISPLAY_NAME_LENGTH = 60;

/**
 * `From` header for status page emails. The page title is customer input, so
 * drop anything that would break the quoted display name (quotes, angle
 * brackets, backslashes, control chars) or make it look like an address (`@`),
 * and cap the length so it doesn't read as spam in the inbox.
 */
export function statusPageFrom(pageTitle: string | null | undefined) {
  const cleaned = (pageTitle ?? "")
    .replace(/["<>\\@\p{Cc}]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  const name = Array.from(cleaned)
    .slice(0, MAX_DISPLAY_NAME_LENGTH)
    .join("")
    .trim();
  const address = env.EMAIL_SUBSCRIBERS_ADDRESS ?? SUBSCRIBERS_ADDRESS;
  return `"${name || "openstatus"}" <${address}>`;
}

/** `From` of monitor, private location, webhook and incident alerts. */
export function alertsFrom() {
  return env.EMAIL_ALERTS_FROM ?? ALERTS_FROM;
}

/** `From` of sign-in links, invitations and account notices. */
export function accountFrom() {
  return env.EMAIL_ACCOUNT_FROM ?? ACCOUNT_FROM;
}

/**
 * `From` of the emails upstream signs with a person's name; each caller passes
 * its own default, and one setting replaces them all.
 */
export function personalFrom(upstream: string) {
  return env.EMAIL_PERSONAL_FROM ?? upstream;
}
