import { emailSetting } from "./settings";

const MAX_DISPLAY_NAME_LENGTH = 60;

function displayName(value: string) {
  const cleaned = value
    .replace(/["<>\\@\p{Cc}]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  return Array.from(cleaned).slice(0, MAX_DISPLAY_NAME_LENGTH).join("").trim();
}

/**
 * `From` header for status page emails. The page title is customer input, so
 * drop anything that would break the quoted display name (quotes, angle
 * brackets, backslashes, control chars) or make it look like an address (`@`),
 * and cap the length so it doesn't read as spam in the inbox.
 */
export function statusPageFrom(pageTitle: string | null | undefined) {
  const name =
    displayName(pageTitle ?? "") ||
    displayName(emailSetting("EMAIL_FOOTER_NAME"));
  return `"${name}" <${emailSetting("EMAIL_SUBSCRIBERS_ADDRESS")}>`;
}

/** `From` of monitor, private location, webhook and incident alerts. */
export function alertsFrom() {
  return emailSetting("EMAIL_ALERTS_FROM");
}

/** `From` of sign-in links, invitations and account notices. */
export function accountFrom() {
  return emailSetting("EMAIL_ACCOUNT_FROM");
}

/** `From` of the emails written as from a person: welcome, follow-ups, plan notices. */
export function personalFrom() {
  return emailSetting("EMAIL_PERSONAL_FROM");
}

export function replyTo() {
  return emailSetting("EMAIL_REPLY_TO");
}
