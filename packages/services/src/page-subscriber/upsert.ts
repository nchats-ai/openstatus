import { and, desc, eq, inArray, isNull } from "@openstatus/db";
import {
  page,
  pageComponent,
  pageSubscriber,
  pageSubscriberToPageComponent,
  selectPageSubscriberSchema,
} from "@openstatus/db/src/schema";
import { VERIFICATION_LINK_MS } from "@openstatus/subscriptions/email-settings";

import { emitAudit } from "../audit";
import {
  type DB,
  type ServiceContext,
  getReadDb,
  withTransaction,
  dbOnlyContext,
} from "../context";
import {
  NotFoundError,
  PreconditionFailedError,
  ValidationError,
} from "../errors";
import { type PageVisitor, requirePageAccess } from "../page-access";
import { assertSubscribersAllowed, parseWorkspaceForContext } from "./internal";
import { UpsertSelfSignupSubscriberInput } from "./schemas";
import { isSignUpLapsed, sentWithinResendInterval } from "./verification-link";

/** A pending row's link as it was before a request wrote over it. */
export type EarlierLink = {
  token: string | null;
  expiresAt: Date | null;
  componentIds: number[];
};

export type UpsertSelfSignupResult = {
  id: number;
  pageId: number;
  pageName: string;
  pageSlug: string;
  customDomain: string | null;
  /** The page's default language, which its emails are written in. */
  pageLocale?: string;
  channelType: "email" | "webhook" | "slack";
  email: string;
  token: string | null;
  /** When the address was first asked for, as the row holds it after this call. */
  createdAt: Date | null;
  /** The expiry of the last send, as the row holds it after this call. */
  expiresAt: Date | null;
  /** What this call wrote over; none for a row that is new or started anew. */
  earlier?: EarlierLink;
  acceptedAt: Date | null;
  unsubscribedAt?: Date | null;
  componentIds: number[];
  /** False when nothing was written and no confirmation link is to be sent. */
  sendLink: boolean;
};

/**
 * Self-signup entry point: a visitor on a public status page subscribes
 * by email. There is no authenticated actor and no `ctx.workspace` at
 * the call site — both are resolved from the page row inside this
 * function so audit emission still happens with a `subscriber` actor
 * attributable to the resulting `pageSubscriber.id`.
 *
 * Audit emission rules:
 *   - new row inserted          → `page_subscriber.create`
 *   - pending row, scope merged → `page_subscriber.update` with
 *                                  `metadata: { componentIds: merged }`
 *                                  (otherwise diffTopLevel would skip a
 *                                  components-only change)
 *   - pending row past its
 *     lifetime, started anew    → the same, with the services asked for now
 *                                  and `metadata: { restarted: true }` (the
 *                                  diff leaves `createdAt` out)
 *   - already verified row      → no audit (no-op return)
 *   - visitor, unconfirmed row sent
 *     a link within the resend
 *     interval,
 *     ended since or not         → no audit (no-op return)
 */
// Token-addressed self-service by an anonymous visitor: the audit actor is
// `subscriber`, for which `requireScope` is a documented no-op.
// oxlint-disable-next-line openstatus/services-mutation-guards
export async function upsertSelfSignupSubscriber(args: {
  input: UpsertSelfSignupSubscriberInput;
  /** `null` only when the caller already authorized the request (workspace API). */
  visitor: PageVisitor | null;
  db?: DB;
}): Promise<UpsertSelfSignupResult> {
  const input = UpsertSelfSignupSubscriberInput.parse(args.input);
  const componentIds = input.componentIds ?? [];

  const readDb = getReadDb(dbOnlyContext(args.db));
  const pageData = await readDb.query.page.findFirst({
    where: eq(page.id, input.pageId),
    with: { workspace: true },
  });
  if (!pageData) {
    throw new NotFoundError("page", input.pageId);
  }
  if (args.visitor) await requirePageAccess(pageData, args.visitor);
  const workspace = parseWorkspaceForContext(pageData.workspace);
  // Plan-gate before any DB writes — same upsell semantics as the
  // dashboard `createPageSubscriber` path. Free-plan pages don't
  // accept self-signups; the row never exists.
  assertSubscribersAllowed(workspace);
  // The page's channels are what it offers visitors; an owner can still add one.
  if (args.visitor && !pageData.subscriptionChannels.includes("email")) {
    throw new PreconditionFailedError(
      "This page does not accept email subscriptions.",
    );
  }

  const emailLower = input.email.toLowerCase();

  return withTransaction(dbOnlyContext(args.db), async (tx) => {
    if (componentIds.length > 0) {
      const valid = await tx
        .select({ id: pageComponent.id })
        .from(pageComponent)
        .where(
          and(
            eq(pageComponent.pageId, input.pageId),
            inArray(pageComponent.id, componentIds),
          ),
        )
        .all();
      if (valid.length !== componentIds.length) {
        throw new ValidationError("Some components do not belong to this page");
      }
    }

    const sameAddress = and(
      eq(pageSubscriber.email, emailLower),
      eq(pageSubscriber.pageId, input.pageId),
      eq(pageSubscriber.channelType, "email"),
    );
    const existing = await tx.query.pageSubscriber.findFirst({
      where: and(sameAddress, isNull(pageSubscriber.unsubscribedAt)),
      with: { components: true },
    });
    const lastEnded =
      args.visitor && !existing
        ? await tx.query.pageSubscriber.findFirst({
            where: sameAddress,
            orderBy: desc(pageSubscriber.id),
            with: { components: true },
          })
        : undefined;
    const latest = existing ?? lastEnded;

    // Ending a sign-up that was never confirmed does not give the address
    // another e-mail sooner. A workspace credential may widen and renew a
    // pending row at any time, but the e-mail service sends an identical
    // message only once in 24 hours.
    const heldBack =
      !!args.visitor &&
      !latest?.acceptedAt &&
      sentWithinResendInterval(latest?.expiresAt);

    if (latest && (existing?.acceptedAt || heldBack)) {
      return {
        id: latest.id,
        pageId: latest.pageId,
        pageName: pageData.title,
        pageSlug: pageData.slug,
        customDomain: pageData.customDomain,
        pageLocale: pageData.defaultLocale,
        channelType: latest.channelType,
        email: latest.email ?? emailLower,
        token: latest.token,
        createdAt: latest.createdAt,
        expiresAt: latest.expiresAt,
        acceptedAt: latest.acceptedAt,
        unsubscribedAt: latest.unsubscribedAt,
        componentIds: latest.components.map((c) => c.pageComponentId),
        sendLink: false,
      };
    }

    if (existing) {
      // Pending row — merge components, refresh expiry. One past its lifetime
      // starts anew, as a first request for what is asked for now.
      const now = Date.now();
      const restarts = isSignUpLapsed(existing.createdAt, now);
      const currentIds = existing.components.map((c) => c.pageComponentId);
      // Empty scope means the entire page, so it absorbs component scopes.
      const mergedIds =
        currentIds.length === 0 || componentIds.length === 0
          ? []
          : [...new Set([...currentIds, ...componentIds])];
      const nextIds = restarts ? componentIds : mergedIds;
      const newIds = nextIds.filter((id) => !currentIds.includes(id));
      const droppedIds = currentIds.filter((id) => !nextIds.includes(id));
      const scopeChanged = newIds.length > 0 || droppedIds.length > 0;
      // A link issued for the previous scope must not authorize wider coverage.
      const token =
        restarts || scopeChanged ? crypto.randomUUID() : existing.token;
      const createdAt = restarts ? new Date(now) : existing.createdAt;

      if (droppedIds.length > 0) {
        await tx
          .delete(pageSubscriberToPageComponent)
          .where(
            and(
              eq(pageSubscriberToPageComponent.pageSubscriberId, existing.id),
              inArray(
                pageSubscriberToPageComponent.pageComponentId,
                droppedIds,
              ),
            ),
          )
          .run();
      }

      if (newIds.length > 0) {
        await tx
          .insert(pageSubscriberToPageComponent)
          .values(
            newIds.map((compId) => ({
              pageSubscriberId: existing.id,
              pageComponentId: compId,
            })),
          )
          .onConflictDoNothing()
          .run();
      }

      const newExpiresAt = new Date(now + VERIFICATION_LINK_MS);
      const beforeRow = selectPageSubscriberSchema.parse(existing);
      const updatedRow = await tx
        .update(pageSubscriber)
        .set({
          token,
          createdAt,
          expiresAt: newExpiresAt,
          updatedAt: new Date(now),
        })
        .where(eq(pageSubscriber.id, existing.id))
        .returning()
        .get();
      const afterRow = selectPageSubscriberSchema.parse(updatedRow ?? existing);

      const auditCtx: ServiceContext = {
        workspace,
        actor: { type: "subscriber", subscriberId: existing.id },
        db: tx,
      };

      // Strip token (capability for self-manage / unsubscribe URLs).
      // Component scope changes don't show in the row diff — surface
      // them via metadata so the audit row carries actual signal.
      const { token: _bt, ...beforeSnap } = beforeRow;
      const { token: _at, ...afterSnap } = afterRow;
      const metadata = {
        ...(scopeChanged ? { componentIds: nextIds } : {}),
        ...(restarts ? { restarted: true } : {}),
      };
      await emitAudit(tx, auditCtx, {
        action: "page_subscriber.update",
        entityType: "page_subscriber",
        entityId: existing.id,
        before: beforeSnap,
        after: afterSnap,
        ...(scopeChanged || restarts ? { metadata } : {}),
      });

      return {
        id: existing.id,
        pageId: existing.pageId,
        pageName: pageData.title,
        pageSlug: pageData.slug,
        customDomain: pageData.customDomain,
        pageLocale: pageData.defaultLocale,
        channelType: existing.channelType,
        email: existing.email ?? emailLower,
        token,
        createdAt,
        expiresAt: newExpiresAt,
        earlier: restarts
          ? undefined
          : {
              token: existing.token,
              expiresAt: existing.expiresAt,
              componentIds: currentIds,
            },
        acceptedAt: null,
        componentIds: nextIds,
        sendLink: true,
      };
    }

    // No existing row — create.
    const token = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + VERIFICATION_LINK_MS);
    const inserted = await tx
      .insert(pageSubscriber)
      .values({
        channelType: "email",
        email: emailLower,
        webhookUrl: null,
        pageId: input.pageId,
        source: "self_signup",
        token,
        expiresAt,
      })
      .returning()
      .get();

    if (componentIds.length > 0) {
      await tx
        .insert(pageSubscriberToPageComponent)
        .values(
          componentIds.map((compId) => ({
            pageSubscriberId: inserted.id,
            pageComponentId: compId,
          })),
        )
        .run();
    }

    const auditCtx: ServiceContext = {
      workspace,
      actor: { type: "subscriber", subscriberId: inserted.id },
      db: tx,
    };
    const { token: _t, ...after } = selectPageSubscriberSchema.parse(inserted);
    await emitAudit(tx, auditCtx, {
      action: "page_subscriber.create",
      entityType: "page_subscriber",
      entityId: inserted.id,
      after,
      ...(componentIds.length > 0 ? { metadata: { componentIds } } : {}),
    });

    return {
      id: inserted.id,
      pageId: inserted.pageId,
      pageName: pageData.title,
      pageSlug: pageData.slug,
      customDomain: pageData.customDomain,
      pageLocale: pageData.defaultLocale,
      channelType: "email" as const,
      email: inserted.email ?? emailLower,
      token: inserted.token,
      createdAt: inserted.createdAt,
      expiresAt: inserted.expiresAt,
      acceptedAt: inserted.acceptedAt ?? null,
      unsubscribedAt: inserted.unsubscribedAt ?? null,
      componentIds,
      sendLink: true,
    };
  });
}
