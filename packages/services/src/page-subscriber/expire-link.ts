import { and, eq, inArray, isNull } from "@openstatus/db";
import {
  pageComponent,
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
 *   such link, and its own expires. Services deleted meanwhile are not restored,
 *   and the row ends when none of its earlier ones is left.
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

  // The services changed if, and only if, the token did.
  const earlierIds =
    !input.answerLost && input.earlier && input.earlier.token !== input.token
      ? input.earlier.componentIds
      : undefined;

  await withTransaction(dbOnlyContext(args.db), async (tx) => {
    // Some of the earlier services may have been deleted since.
    const restoredIds = earlierIds?.length
      ? (
          await tx
            .select({ id: pageComponent.id })
            .from(pageComponent)
            .where(
              and(
                inArray(pageComponent.id, earlierIds),
                eq(pageComponent.pageId, row.pageId),
              ),
            )
            .all()
        ).map((c) => c.id)
      : earlierIds;
    // With none left, restoring the row would widen it to the whole page.
    const emptied = !!earlierIds?.length && restoredIds?.length === 0;

    const before = selectPageSubscriberSchema.parse(row);
    const updated = await tx
      .update(pageSubscriber)
      .set({
        ...afterFailedSend(input),
        ...(emptied ? { unsubscribedAt: new Date() } : {}),
        updatedAt: new Date(),
      })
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

    if (restoredIds) {
      await tx
        .delete(pageSubscriberToPageComponent)
        .where(eq(pageSubscriberToPageComponent.pageSubscriberId, row.id))
        .run();
    }
    if (restoredIds && restoredIds.length > 0) {
      await tx
        .insert(pageSubscriberToPageComponent)
        .values(
          restoredIds.map((id) => ({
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
        ...(restoredIds ? { componentIds: restoredIds } : {}),
        ...(emptied ? { reason: "components_deleted" } : {}),
      },
    });
  });
}
