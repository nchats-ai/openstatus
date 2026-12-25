import { VERIFICATION_LINK_MS } from "@openstatus/subscriptions/email-settings";

/** How long a sign-up nobody confirms lasts, from its first request. */
export const PENDING_SIGNUP_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * The least time between two confirmation e-mails a visitor can ask for. The
 * e-mail service drops a message it already took in the last 24 hours, and it
 * takes one a moment after the row says so: the minutes over a day keep a
 * resend from being asked for while it would still be dropped.
 */
export const VISITOR_RESEND_INTERVAL_MS = (24 * 60 + 5) * 60 * 1000;

/** The row's `createdAt` and `expiresAt`: its first request and its last send. */
type LinkDates = { createdAt: Date | null; expiresAt: Date | null };

/**
 * True within the resend interval of the last send. A link is given
 * VERIFICATION_LINK_MS when it is sent, so its expiry says when that was. A
 * send that failed leaves an expiry that says otherwise: now, that of the send
 * before it, or one interval earlier.
 */
export function sentWithinResendInterval(
  expiresAt: Date | null | undefined,
): boolean {
  return (
    !!expiresAt &&
    expiresAt.getTime() >
      Date.now() + VERIFICATION_LINK_MS - VISITOR_RESEND_INTERVAL_MS
  );
}

function signUpEndsAt(createdAt: Date | null): number {
  return createdAt
    ? createdAt.getTime() + PENDING_SIGNUP_LIFETIME_MS
    : Number.POSITIVE_INFINITY;
}

/** True once an unconfirmed sign-up is past its lifetime. */
export function isSignUpLapsed(createdAt: Date | null, now: number): boolean {
  return signUpEndsAt(createdAt) <= now;
}

/**
 * When a pending row's link stops working: the expiry its last send gave it,
 * or the end of the sign-up if that comes first. `null` when neither is set.
 */
export function verificationLinkEndsAt(link: LinkDates): Date | null {
  const endsAt = Math.min(
    link.expiresAt?.getTime() ?? Number.POSITIVE_INFINITY,
    signUpEndsAt(link.createdAt),
  );
  return Number.isFinite(endsAt) ? new Date(endsAt) : null;
}

/** How long the link a send has just written works, from that send. */
export function verificationLinkTermMs(link: LinkDates): number | undefined {
  if (!link.expiresAt) return undefined;
  const sentAt = link.expiresAt.getTime() - VERIFICATION_LINK_MS;
  return Math.min(VERIFICATION_LINK_MS, signUpEndsAt(link.createdAt) - sentAt);
}
