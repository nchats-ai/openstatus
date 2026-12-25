import { and, asc, eq, inArray } from "@openstatus/db";
import { pageComponent } from "@openstatus/db/src/schema";
import { getChannel } from "@openstatus/subscriptions";
import {
  statusPageUrl,
  unlessUnconfigured,
} from "@openstatus/subscriptions/email-settings";

import { type DB, dbOnlyContext, getReadDb } from "../context";
import { InternalServiceError } from "../errors";
import type { UpsertSelfSignupResult } from "./upsert";
import { verificationLinkTermMs } from "./verification-link";

type VerifiableSubscriber = Pick<
  UpsertSelfSignupResult,
  | "id"
  | "pageId"
  | "pageName"
  | "pageSlug"
  | "customDomain"
  | "pageLocale"
  | "email"
  | "token"
  | "acceptedAt"
  | "createdAt"
  | "expiresAt"
  | "componentIds"
>;

/** The chosen services, as the page names and orders them. */
async function chosenServiceNames(
  subscriber: VerifiableSubscriber,
  db: DB,
): Promise<string[]> {
  if (subscriber.componentIds.length === 0) return [];
  const rows = await db
    .select({ name: pageComponent.name })
    .from(pageComponent)
    .where(
      and(
        eq(pageComponent.pageId, subscriber.pageId),
        inArray(pageComponent.id, subscriber.componentIds),
      ),
    )
    // A repeat is told by its text, so the order must be the same every time.
    .orderBy(
      asc(pageComponent.order),
      asc(pageComponent.groupOrder),
      asc(pageComponent.id),
    )
    .all();
  return rows.map((row) => row.name);
}

async function emailVerification(args: {
  subscriber: VerifiableSubscriber;
  db?: DB;
}): Promise<true> {
  const { subscriber } = args;
  if (!subscriber.email || !subscriber.token || subscriber.acceptedAt) {
    return true;
  }

  const channel = getChannel("email");
  if (!channel?.sendVerification) {
    throw new InternalServiceError("Email channel not found");
  }

  await channel.sendVerification(
    {
      id: subscriber.id,
      pageId: subscriber.pageId,
      pageName: subscriber.pageName,
      pageSlug: subscriber.pageSlug,
      customDomain: subscriber.customDomain,
      pageLocale: subscriber.pageLocale,
      componentIds: subscriber.componentIds,
      componentNames: await chosenServiceNames(
        subscriber,
        getReadDb(dbOnlyContext(args.db)),
      ),
      channelType: "email",
      email: subscriber.email,
      token: subscriber.token,
      linkTermMs: verificationLinkTermMs(subscriber),
    },
    `${statusPageUrl(subscriber)}/verify/${subscriber.token}`,
  );
  return true;
}

/**
 * Emails the double opt-in link to the subscriber's own address; the token
 * is never returned to the caller. No-op for a verified or tokenless row.
 * A missing e-mail setting is logged, nothing is sent and the result is
 * `undefined`; a send that fails rejects, with `SendAnswerLostError` when the
 * e-mail may have been sent.
 */
export const sendSubscriberVerification = unlessUnconfigured(emailVerification);
