import { getChannel } from "@openstatus/subscriptions";
import {
  statusPageUrl,
  unlessUnconfigured,
} from "@openstatus/subscriptions/email-settings";

import { InternalServiceError } from "../errors";
import type { UpsertSelfSignupResult } from "./upsert";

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
>;

async function emailVerification(args: {
  subscriber: VerifiableSubscriber;
}): Promise<void> {
  const { subscriber } = args;
  if (!subscriber.email || !subscriber.token || subscriber.acceptedAt) return;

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
      componentIds: [],
      channelType: "email",
      email: subscriber.email,
      token: subscriber.token,
    },
    `${statusPageUrl(subscriber)}/verify/${subscriber.token}`,
  );
}

/**
 * Emails the double opt-in link to the subscriber's own address; the token
 * is never returned to the caller. No-op for a verified or tokenless row.
 * A missing e-mail setting is logged and nothing is sent.
 */
export const sendSubscriberVerification = unlessUnconfigured(emailVerification);
