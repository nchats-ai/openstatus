import { SendAnswerLostError } from "@openstatus/subscriptions/email-settings";
import { withoutQueryParams } from "@openstatus/utils/src/query-error";

import { expireSubscriberLink } from "./expire-link";
import type { EarlierLink } from "./upsert";

/**
 * Sends a confirmation link; what the request wrote for one that failed is
 * taken back (see `expireSubscriberLink`), so that the next sign-up sends one.
 * `send` resolves to `undefined` when it sent nothing, and rejects with
 * `SendAnswerLostError` when it may have. Its failure reaches the caller, which
 * logs it; a take-back that fails is only logged here, so it never takes that
 * failure's place.
 */
export async function sendOrExpireLink(args: {
  /** The link as this request wrote it. */
  link: {
    id: number;
    token: string | null;
    expiresAt: Date | null;
    earlier?: EarlierLink;
  };
  send: () => Promise<unknown>;
}): Promise<void> {
  let sent: unknown;
  let answerLost = false;
  try {
    sent = await args.send();
  } catch (error) {
    answerLost = error instanceof SendAnswerLostError;
    throw error;
  } finally {
    const { id, token, expiresAt, earlier } = args.link;
    if (sent === undefined && token && expiresAt) {
      await expireSubscriberLink({
        input: { id, token, expiresAt, earlier, answerLost },
      }).catch((error: unknown) => {
        console.error(
          "Failed to take back an unsent link",
          withoutQueryParams(error),
        );
      });
    }
  }
}
