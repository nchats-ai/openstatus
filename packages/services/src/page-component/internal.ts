import { and, count, eq, inArray, isNull } from "@openstatus/db";
import {
  monitor,
  page,
  pageComponent,
  pageComponentGroup,
  pageSubscriber,
  pageSubscriberToPageComponent,
} from "@openstatus/db/src/schema";
import { chunk } from "@openstatus/outbox";

import { type AuditEntry, emitAudits } from "../audit";
import type { DB, ServiceContext } from "../context";
import { ForbiddenError, NotFoundError, ValidationError } from "../errors";
import { findMissingMonitorId } from "../monitor/internal";

/** Ids per statement, well under SQLite's limit of bound variables. */
const REMOVE_CHUNK_SIZE = 500;

/**
 * Deletes page components. Every deletion goes through here: a subscriber with
 * no rows in `page_subscriber_to_page_component` follows the whole page, so
 * whoever chose only these is unsubscribed first, or the cascade would widen
 * their subscription.
 *
 * The caller has checked the scope and passes its transaction. Ids outside
 * `ctx.workspace` are ignored.
 */
export async function removePageComponents(args: {
  tx: DB;
  ctx: ServiceContext;
  ids: readonly number[];
}): Promise<void> {
  const { tx, ctx } = args;

  const ids: number[] = [];
  for (const some of chunk([...new Set(args.ids)], REMOVE_CHUNK_SIZE)) {
    const owned = await tx
      .select({ id: pageComponent.id })
      .from(pageComponent)
      .where(
        and(
          inArray(pageComponent.id, some),
          eq(pageComponent.workspaceId, ctx.workspace.id),
        ),
      )
      .all();
    ids.push(...owned.map((row) => row.id));
  }

  await endSubscriptionsToOnly({ tx, ctx, ids });

  for (const some of chunk(ids, REMOVE_CHUNK_SIZE)) {
    await tx.delete(pageComponent).where(inArray(pageComponent.id, some));
  }
}

/** Unsubscribes whoever chose some of these components and nothing else. */
async function endSubscriptionsToOnly(args: {
  tx: DB;
  ctx: ServiceContext;
  ids: readonly number[];
}): Promise<void> {
  const { tx, ctx, ids } = args;
  const links = pageSubscriberToPageComponent;

  // the links that go, by active subscriber
  const going = new Map<number, number[]>();
  for (const some of chunk(ids, REMOVE_CHUNK_SIZE)) {
    const rows = await tx
      .select({
        subscriberId: links.pageSubscriberId,
        componentId: links.pageComponentId,
      })
      .from(links)
      .innerJoin(pageSubscriber, eq(pageSubscriber.id, links.pageSubscriberId))
      .where(
        and(
          isNull(pageSubscriber.unsubscribedAt),
          inArray(links.pageComponentId, some),
        ),
      )
      .all();
    for (const { subscriberId, componentId } of rows) {
      going.set(subscriberId, [
        ...(going.get(subscriberId) ?? []),
        componentId,
      ]);
    }
  }

  // whoever has no other link
  const emptied = new Map<number, number[]>();
  for (const some of chunk([...going.keys()], REMOVE_CHUNK_SIZE)) {
    const rows = await tx
      .select({ subscriberId: links.pageSubscriberId, total: count() })
      .from(links)
      .where(inArray(links.pageSubscriberId, some))
      .groupBy(links.pageSubscriberId)
      .all();
    for (const { subscriberId, total } of rows) {
      const previous = going.get(subscriberId);
      if (previous?.length === total) {
        emptied.set(
          subscriberId,
          previous.sort((a, b) => a - b),
        );
      }
    }
  }

  const now = new Date();
  const ended = { unsubscribedAt: now, updatedAt: now };
  for (const some of chunk([...emptied.keys()], REMOVE_CHUNK_SIZE)) {
    const rows = await tx
      .select()
      .from(pageSubscriber)
      .where(inArray(pageSubscriber.id, some))
      .all();
    await tx
      .update(pageSubscriber)
      .set(ended)
      .where(inArray(pageSubscriber.id, some));
    await emitAudits(
      tx,
      ctx,
      rows.map(({ token: _token, ...before }): AuditEntry => ({
        action: "page_subscriber.update",
        entityType: "page_subscriber",
        entityId: before.id,
        before,
        after: { ...before, ...ended },
        metadata: {
          reason: "components_deleted",
          previousComponentIds: emptied.get(before.id),
          componentIds: [],
        },
      })),
    );
  }
}

/** Assert a page is in the workspace. Throws `ForbiddenError` otherwise. */
export async function assertPageInWorkspace(args: {
  tx: DB;
  pageId: number;
  workspaceId: number;
}): Promise<void> {
  const { tx, pageId, workspaceId } = args;
  const row = await tx
    .select({ id: page.id })
    .from(page)
    .where(and(eq(page.id, pageId), eq(page.workspaceId, workspaceId)))
    .get();
  if (!row) throw new ForbiddenError("You don't have access to this page.");
}

/** Load a component by id, scoped to the workspace. */
export async function getPageComponentInWorkspace(args: {
  tx: DB;
  id: number;
  workspaceId: number;
}) {
  const { tx, id, workspaceId } = args;
  const row = await tx
    .select()
    .from(pageComponent)
    .where(
      and(eq(pageComponent.id, id), eq(pageComponent.workspaceId, workspaceId)),
    )
    .get();
  if (!row) throw new NotFoundError("page_component", id);
  return row;
}

/**
 * Assert a group exists and sits on `pageId`. Workspace scope alone isn't
 * enough — a group from a sibling page would otherwise be accepted and the
 * component would render under a group it isn't on. Reported as not-found
 * so the check doesn't confirm the group exists on another page.
 */
export async function assertGroupOnPage(args: {
  tx: DB;
  groupId: number;
  pageId: number;
  workspaceId: number;
}): Promise<void> {
  const { tx, groupId, pageId, workspaceId } = args;
  const row = await tx
    .select({ pageId: pageComponentGroup.pageId })
    .from(pageComponentGroup)
    .where(
      and(
        eq(pageComponentGroup.id, groupId),
        eq(pageComponentGroup.workspaceId, workspaceId),
      ),
    )
    .get();
  if (!row || row.pageId !== pageId) {
    throw new NotFoundError("page_component_group", groupId);
  }
}

/** Throws `NotFoundError` for the first id that is not a live monitor of the workspace. */
export async function validateMonitorIds(args: {
  tx: DB;
  workspaceId: number;
  monitorIds: ReadonlyArray<number>;
}): Promise<void> {
  const missing = await findMissingMonitorId({
    tx: args.tx,
    workspaceId: args.workspaceId,
    ids: [...args.monitorIds],
  });
  if (missing !== undefined) throw new NotFoundError("monitor", missing);
}

// Ping details are private and a heartbeat has no latency to chart, so the
// public monitor pages never show one.
export async function assertNoPublicHeartbeat(args: {
  tx: DB;
  workspaceId: number;
  monitorIds: ReadonlyArray<number>;
}): Promise<void> {
  if (args.monitorIds.length === 0) return;
  const row = await args.tx
    .select({ id: monitor.id })
    .from(monitor)
    .where(
      and(
        eq(monitor.workspaceId, args.workspaceId),
        eq(monitor.jobType, "heartbeat"),
        inArray(monitor.id, [...args.monitorIds]),
      ),
    )
    .get();
  if (row) {
    throw new ValidationError("Heartbeat monitors cannot be public");
  }
}
