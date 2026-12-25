import { and, eq, isNull } from "@openstatus/db";
import {
  pageSubscriber,
  pageSubscriberToPageComponent,
  selectPageSubscriberSchema,
} from "@openstatus/db/src/schema";

import { emitAudit } from "../audit";
import {
  type DB,
  type ServiceContext,
  withTransaction,
  dbOnlyContext,
} from "../context";
import { resolveSubscriberByToken } from "./internal";
import { ExpireSubscriberLinkInput } from "./schemas";
import { VISITOR_RESEND_INTERVAL_MS } from "./verification-link";

/** What the row holds once its send has failed. */
function afterFailedSend(input: ExpireSubscriberLinkInput) {
  if (input.answerLost) {
    return {
      expiresAt: new Date(
        input.expiresAt.getTime() - VISITOR_RESEND_INTERVAL_MS,
      ),
    };
  }
  if (!input.earlier) return { expiresAt: new Date() };
  const { token, expiresAt } = input.earlier;
  return { token, expiresAt };
}

/**
 * Takes back what a sign-up wrote for a confirmation e-mail that failed, so
 * that the next sign-up sends one.
 *
 * - Not sent: the row is again as it was, so a link sent before keeps working
 *   for the services it was sent for. A row that is new or started anew has no
 *   such link, and its own expires.
 * - Sent or not, the answers were lost: the link and its services stay, and its
 *   expiry goes back by the resend interval. The e-mail service drops the next
 *   request's message if it is the same and the lost one arrived. If it is
 *   another one (other services, a shorter link term, a new sign-up), another
 *   e-mail may follow the same day; nobody outside can cause that.
 *
 * Only the link as that request wrote it: a row confirmed, ended, renewed or
 * given a new token meanwhile is left as it is. Times are stored in whole
 * seconds, so a renewal within the same second counts as the same link.
 */
// oxlint-disable-next-line openstatus/services-mutation-guards -- the audit actor is the row's own `subscriber`, for which `requireScope` is a documented no-op
export async function expireSubscriberLink(args: {
  input: ExpireSubscriberLinkInput;
  db?: DB;
}): Promise<void> {
  const input = ExpireSubscriberLinkInput.parse(args.input);

  const resolved = await resolveSubscriberByToken({
    db: args.db,
    token: input.token,
  });
  if (!resolved || resolved.row.id !== input.id) return;
  const { row, pageData } = resolved;

  await withTransaction(dbOnlyContext(args.db), async (tx) => {
    const before = selectPageSubscriberSchema.parse(row);
    const updated = await tx
      .update(pageSubscriber)
      .set({ ...afterFailedSend(input), updatedAt: new Date() })
      .where(
        and(
          eq(pageSubscriber.id, row.id),
          eq(pageSubscriber.token, input.token),
          eq(pageSubscriber.expiresAt, input.expiresAt),
          isNull(pageSubscriber.acceptedAt),
          isNull(pageSubscriber.unsubscribedAt),
        ),
      )
      .returning()
      .get();
    if (!updated) return;
    const after = selectPageSubscriberSchema.parse(updated);

    // The services changed if, and only if, the token did.
    const earlierIds =
      !input.answerLost && input.earlier && input.earlier.token !== input.token
        ? input.earlier.componentIds
        : undefined;
    if (earlierIds) {
      await tx
        .delete(pageSubscriberToPageComponent)
        .where(eq(pageSubscriberToPageComponent.pageSubscriberId, row.id))
        .run();
    }
    if (earlierIds && earlierIds.length > 0) {
      await tx
        .insert(pageSubscriberToPageComponent)
        .values(
          earlierIds.map((id) => ({
            pageSubscriberId: row.id,
            pageComponentId: id,
          })),
        )
        .run();
    }

    const auditCtx: ServiceContext = {
      workspace: pageData.workspace,
      actor: { type: "subscriber", subscriberId: row.id },
      db: tx,
    };
    const { token: _bt, ...beforeSnap } = before;
    const { token: _at, ...afterSnap } = after;
    await emitAudit(tx, auditCtx, {
      action: "page_subscriber.update",
      entityType: "page_subscriber",
      entityId: row.id,
      before: beforeSnap,
      after: afterSnap,
      metadata: {
        confirmationEmail: input.answerLost ? "answer_lost" : "not_sent",
        ...(earlierIds ? { componentIds: earlierIds } : {}),
      },
    });
  });
}
