import { and, eq, isNull } from "@openstatus/db";
import {
  pageSubscriber,
  selectPageSubscriberSchema,
} from "@openstatus/db/src/schema";

import { emitAudit } from "../audit";
import {
  type DB,
  type ServiceContext,
  withTransaction,
  dbOnlyContext,
} from "../context";
import { NotFoundError } from "../errors";
import { resolveSubscriberByToken } from "./internal";
import { UnsubscribeSubscriberInput } from "./schemas";

/**
 * Token-addressed unsubscribe, both for self-signup and vendor-added
 * rows (the action is the same — set `unsubscribedAt`). Idempotent: a
 * second call on an already-unsubscribed row returns silently with no
 * audit emit.
 */
// Token-addressed self-service by an anonymous visitor: the audit actor is
// `subscriber`, for which `requireScope` is a documented no-op.
// oxlint-disable-next-line openstatus/services-mutation-guards
export async function unsubscribeSubscriber(args: {
  input: UnsubscribeSubscriberInput;
  db?: DB;
}): Promise<void> {
  const input = UnsubscribeSubscriberInput.parse(args.input);

  const resolved = await resolveSubscriberByToken({
    db: args.db,
    token: input.token,
    domain: input.domain,
  });
  if (!resolved) throw new NotFoundError("page_subscriber");
  const { row, pageData } = resolved;

  // Idempotent — no row, no audit on the second call.
  if (row.unsubscribedAt) return;

  await withTransaction(dbOnlyContext(args.db), async (tx) => {
    const before = selectPageSubscriberSchema.parse(row);
    const updated = await tx
      .update(pageSubscriber)
      .set({ unsubscribedAt: new Date(), updatedAt: new Date() })
      .where(
        and(
          eq(pageSubscriber.id, row.id),
          eq(pageSubscriber.token, input.token),
          isNull(pageSubscriber.unsubscribedAt),
        ),
      )
      .returning()
      .get();
    // Since the lookup above: ended by another call, deleted, or given a new
    // token. Nothing of this token's is left to end.
    if (!updated) return;
    const after = selectPageSubscriberSchema.parse(updated);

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
    });
  });
}
