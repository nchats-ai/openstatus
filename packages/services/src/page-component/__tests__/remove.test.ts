import { eq } from "@openstatus/db";
import {
  auditLog,
  monitor,
  outbox,
  page,
  pageComponent,
  pageSubscriber,
  pageSubscriberToPageComponent,
  statusReport,
  statusReportUpdate,
  statusReportsToPageComponents,
} from "@openstatus/db/src/schema";
import { beforeAll, describe, expect, test, vi } from "vitest";

import {
  createWorkspaceFixture,
  makeUserCtx,
  readAuditLog,
  withTestTransaction,
} from "../../../test/helpers";
import type { DrizzleTx, ServiceContext } from "../../context";
import { deleteMonitor, deleteMonitors } from "../../monitor/delete";
import { verifySelfSignupSubscriber } from "../../page-subscriber/verify";
import { fanOutPageUpdate } from "../../page-update/fanout";
import { pageUpdateSubjectKey } from "../../page-update/kinds";
import { deletePage } from "../../page/delete";
import { deletePageComponent } from "../delete";
import { removePageComponents } from "../internal";
import { updatePageComponentOrder } from "../update-order";

const TEST_PREFIX = "svc-component-removal-test";

let teamCtx: ServiceContext;
let otherWorkspaceId: number;

beforeAll(async () => {
  const team = (await createWorkspaceFixture("team")).workspace;
  teamCtx = makeUserCtx(team, { userId: 1 });
  otherWorkspaceId = (await createWorkspaceFixture("team")).workspace.id;
});

async function addPage(tx: DrizzleTx) {
  const row = await tx
    .insert(page)
    .values({
      workspaceId: teamCtx.workspace.id,
      title: `${TEST_PREFIX}-page`,
      description: "test",
      slug: `${TEST_PREFIX}-${crypto.randomUUID()}`,
      customDomain: "",
    })
    .returning()
    .get();
  return row.id;
}

async function addComponent(tx: DrizzleTx, pageId: number, monitorId?: number) {
  const row = await tx
    .insert(pageComponent)
    .values({
      workspaceId: teamCtx.workspace.id,
      pageId,
      type: monitorId ? "monitor" : "static",
      monitorId,
      name: `${TEST_PREFIX}-${crypto.randomUUID()}`,
    })
    .returning()
    .get();
  return row.id;
}

async function addMonitor(tx: DrizzleTx) {
  const row = await tx
    .insert(monitor)
    .values({
      workspaceId: teamCtx.workspace.id,
      active: true,
      url: "https://example.com",
      name: `${TEST_PREFIX}-monitor`,
      method: "GET",
      periodicity: "10m",
      regions: "ams",
    })
    .returning()
    .get();
  return row.id;
}

async function addSubscriber(
  tx: DrizzleTx,
  pageId: number,
  componentIds: number[],
  overrides: Partial<typeof pageSubscriber.$inferInsert> = {},
) {
  const row = await tx
    .insert(pageSubscriber)
    .values({
      pageId,
      email: `${crypto.randomUUID()}@example.com`,
      token: crypto.randomUUID(),
      acceptedAt: new Date(),
      ...overrides,
    })
    .returning()
    .get();
  if (componentIds.length > 0) {
    await tx.insert(pageSubscriberToPageComponent).values(
      componentIds.map((pageComponentId) => ({
        pageSubscriberId: row.id,
        pageComponentId,
      })),
    );
  }
  return { id: row.id, token: row.token ?? "" };
}

async function read(tx: DrizzleTx, id: number) {
  const row = await tx.query.pageSubscriber.findFirst({
    where: eq(pageSubscriber.id, id),
    with: { components: true },
  });
  if (!row) return undefined;
  return {
    ended: row.unsubscribedAt !== null,
    componentIds: row.components.map((c) => c.pageComponentId),
  };
}

/** Who a report on `componentId` would be sent to. */
async function recipients(tx: DrizzleTx, pageId: number, componentId: number) {
  const report = await tx
    .insert(statusReport)
    .values({
      workspaceId: teamCtx.workspace.id,
      pageId,
      title: "Outage",
      status: "investigating",
    })
    .returning()
    .get();
  await tx
    .insert(statusReportsToPageComponents)
    .values({ statusReportId: report.id, pageComponentId: componentId });
  const update = await tx
    .insert(statusReportUpdate)
    .values({
      statusReportId: report.id,
      status: "investigating",
      message: "looking",
      date: new Date(),
    })
    .returning()
    .get();
  const subjectKey = pageUpdateSubjectKey(
    "status_report_update",
    update.id,
    update.createdAt,
  );
  await fanOutPageUpdate({
    type: "status_report_update",
    updateId: update.id,
    subjectKey,
    db: tx,
  });
  const rows = await tx
    .select()
    .from(outbox)
    .where(eq(outbox.subjectKey, subjectKey))
    .all();
  return rows.map((r) => (r.payload as { subscriberId: number }).subscriberId);
}

describe("deleting page components", () => {
  test("ends the subscription that chose only the deleted one", async () => {
    await withTestTransaction(async (tx) => {
      const ctx = { ...teamCtx, db: tx };
      const pageId = await addPage(tx);
      const gone = await addComponent(tx, pageId);
      const kept = await addComponent(tx, pageId);
      const only = await addSubscriber(tx, pageId, [gone]);
      const whole = await addSubscriber(tx, pageId, []);

      await deletePageComponent({ ctx, input: { id: gone } });

      expect(await read(tx, only.id)).toEqual({
        ended: true,
        componentIds: [],
      });
      expect(await recipients(tx, pageId, kept)).toEqual([whole.id]);

      const audit = await readAuditLog({
        workspaceId: ctx.workspace.id,
        entityType: "page_subscriber",
        entityId: only.id,
        db: tx,
      });
      expect(audit).toHaveLength(1);
      expect(audit[0]).toMatchObject({
        action: "page_subscriber.update",
        actorType: "user",
        metadata: {
          reason: "components_deleted",
          previousComponentIds: [gone],
          componentIds: [],
        },
      });
      expect(audit[0]?.changedFields).toContain("unsubscribedAt");
      const snapshots = JSON.stringify([audit[0]?.before, audit[0]?.after]);
      expect(snapshots).not.toContain(only.token);
    });
  });

  test("narrows a choice that keeps another, and ends it with the last", async () => {
    await withTestTransaction(async (tx) => {
      const ctx = { ...teamCtx, db: tx };
      const pageId = await addPage(tx);
      const first = await addComponent(tx, pageId);
      const second = await addComponent(tx, pageId);
      const both = await addSubscriber(tx, pageId, [first, second]);

      await deletePageComponent({ ctx, input: { id: first } });
      expect(await read(tx, both.id)).toEqual({
        ended: false,
        componentIds: [second],
      });

      await deletePageComponent({ ctx, input: { id: second } });
      expect(await read(tx, both.id)).toEqual({
        ended: true,
        componentIds: [],
      });
    });
  });

  test("leaves the whole page and another page's subscribers alone", async () => {
    await withTestTransaction(async (tx) => {
      const ctx = { ...teamCtx, db: tx };
      const pageId = await addPage(tx);
      const otherPageId = await addPage(tx);
      const gone = await addComponent(tx, pageId);
      const other = await addComponent(tx, otherPageId);
      const whole = await addSubscriber(tx, pageId, []);
      const elsewhere = await addSubscriber(tx, otherPageId, [other]);
      const elsewhereWhole = await addSubscriber(tx, otherPageId, []);

      await deletePageComponent({ ctx, input: { id: gone } });

      expect(await read(tx, whole.id)).toMatchObject({ ended: false });
      expect(await read(tx, elsewhere.id)).toEqual({
        ended: false,
        componentIds: [other],
      });
      expect(await read(tx, elsewhereWhole.id)).toMatchObject({
        ended: false,
      });
    });
  });

  test("ends an unconfirmed sign-up, whose link no longer confirms", async () => {
    await withTestTransaction(async (tx) => {
      const ctx = { ...teamCtx, db: tx };
      const pageId = await addPage(tx);
      const gone = await addComponent(tx, pageId);
      const pending = await addSubscriber(tx, pageId, [gone], {
        acceptedAt: null,
      });

      await deletePageComponent({ ctx, input: { id: gone } });

      expect(await read(tx, pending.id)).toMatchObject({ ended: true });
      expect(
        await verifySelfSignupSubscriber({
          input: { token: pending.token },
          db: tx,
        }),
      ).toBeNull();
    });
  });

  test("ends a choice of several removed by one layout save", async () => {
    await withTestTransaction(async (tx) => {
      const ctx = { ...teamCtx, db: tx };
      const pageId = await addPage(tx);
      const first = await addComponent(tx, pageId);
      const second = await addComponent(tx, pageId);
      const both = await addSubscriber(tx, pageId, [first, second]);

      await updatePageComponentOrder({
        ctx,
        input: { pageId, components: [], groups: [] },
      });

      expect(await read(tx, both.id)).toMatchObject({ ended: true });
    });
  });

  test("counts a choice as a whole, however many are deleted at once", async () => {
    await withTestTransaction(async (tx) => {
      const ctx = { ...teamCtx, db: tx };
      const pageId = await addPage(tx);
      // more than one statement deletes
      const rows = await tx
        .insert(pageComponent)
        .values(
          Array.from({ length: 501 }, (_, i) => ({
            workspaceId: ctx.workspace.id,
            pageId,
            type: "static" as const,
            name: `${TEST_PREFIX}-many-${i}`,
          })),
        )
        .returning({ id: pageComponent.id });
      const ids = rows.map((r) => r.id).sort((a, b) => a - b);
      const split = await addSubscriber(tx, pageId, [
        ids[0] as number,
        ids[500] as number,
      ]);

      await removePageComponents({ tx, ctx, ids });

      expect(await read(tx, split.id)).toEqual({
        ended: true,
        componentIds: [],
      });
      const audit = await readAuditLog({
        workspaceId: ctx.workspace.id,
        entityType: "page_subscriber",
        entityId: split.id,
        db: tx,
      });
      expect(audit).toHaveLength(1);
      expect(audit[0]?.metadata).toMatchObject({
        previousComponentIds: [ids[0], ids[500]],
      });
    });
  });

  test("records for each ended person the services they chose", async () => {
    await withTestTransaction(async (tx) => {
      const ctx = { ...teamCtx, db: tx };
      const pageId = await addPage(tx);
      const first = await addComponent(tx, pageId);
      const second = await addComponent(tx, pageId);
      const one = await addSubscriber(tx, pageId, [first]);
      const both = await addSubscriber(tx, pageId, [first, second]);

      await removePageComponents({ tx, ctx, ids: [first, second] });

      for (const [subscriber, chosen] of [
        [one, [first]],
        [both, [first, second]],
      ] as const) {
        const [audit] = await readAuditLog({
          workspaceId: ctx.workspace.id,
          entityType: "page_subscriber",
          entityId: subscriber.id,
          db: tx,
        });
        expect(audit?.metadata).toEqual({
          reason: "components_deleted",
          previousComponentIds: chosen,
          componentIds: [],
        });
      }
    });
  });

  test("writes the audit rows of everyone ended in one insert", async () => {
    await withTestTransaction(async (tx) => {
      const ctx = { ...teamCtx, db: tx };
      const pageId = await addPage(tx);
      const gone = await addComponent(tx, pageId);
      await addSubscriber(tx, pageId, [gone]);
      await addSubscriber(tx, pageId, [gone]);
      await addSubscriber(tx, pageId, [gone]);
      const insert = vi.spyOn(tx, "insert");

      await removePageComponents({ tx, ctx, ids: [gone] });

      expect(
        insert.mock.calls.filter(([table]) => table === auditLog),
      ).toHaveLength(1);
      insert.mockRestore();
    });
  });

  test("keeps no webhook address or header in the audit row", async () => {
    await withTestTransaction(async (tx) => {
      const ctx = { ...teamCtx, db: tx };
      const pageId = await addPage(tx);
      const gone = await addComponent(tx, pageId);
      const secret = crypto.randomUUID();
      const hook = await addSubscriber(tx, pageId, [gone], {
        channelType: "webhook",
        email: null,
        webhookUrl: `https://example.com/hook/${secret}`,
        channelConfig: JSON.stringify({
          headers: [{ key: "Authorization", value: secret }],
        }),
      });

      await removePageComponents({ tx, ctx, ids: [gone] });

      expect(await read(tx, hook.id)).toMatchObject({ ended: true });
      const audit = await readAuditLog({
        workspaceId: ctx.workspace.id,
        entityType: "page_subscriber",
        entityId: hook.id,
        db: tx,
      });
      expect(audit).toHaveLength(1);
      expect(JSON.stringify(audit)).not.toContain(secret);
    });
  });

  test("leaves another workspace's component and its subscribers", async () => {
    await withTestTransaction(async (tx) => {
      const ctx = { ...teamCtx, db: tx };
      const pageId = await addPage(tx);
      const foreign = await addComponent(tx, pageId);
      await tx
        .update(pageComponent)
        .set({ workspaceId: otherWorkspaceId })
        .where(eq(pageComponent.id, foreign));
      const only = await addSubscriber(tx, pageId, [foreign]);

      await removePageComponents({ tx, ctx, ids: [foreign] });

      expect(await read(tx, only.id)).toEqual({
        ended: false,
        componentIds: [foreign],
      });
    });
  });

  test("ends the choice of a deleted monitor's service", async () => {
    await withTestTransaction(async (tx) => {
      const ctx = { ...teamCtx, db: tx };
      const pageId = await addPage(tx);
      const monitorId = await addMonitor(tx);
      const component = await addComponent(tx, pageId, monitorId);
      const only = await addSubscriber(tx, pageId, [component]);

      await deleteMonitor({ ctx, input: { id: monitorId } });

      expect(await read(tx, only.id)).toMatchObject({ ended: true });
    });
  });

  test("ends a choice of monitors deleted together", async () => {
    await withTestTransaction(async (tx) => {
      const ctx = { ...teamCtx, db: tx };
      const pageId = await addPage(tx);
      const first = await addMonitor(tx);
      const second = await addMonitor(tx);
      const both = await addSubscriber(tx, pageId, [
        await addComponent(tx, pageId, first),
        await addComponent(tx, pageId, second),
      ]);

      await deleteMonitors({ ctx, input: { ids: [first, second] } });

      expect(await read(tx, both.id)).toMatchObject({ ended: true });
    });
  });

  test("a deleted page takes its subscribers with it", async () => {
    await withTestTransaction(async (tx) => {
      const ctx = { ...teamCtx, db: tx };
      const pageId = await addPage(tx);
      const component = await addComponent(tx, pageId);
      const only = await addSubscriber(tx, pageId, [component]);

      await deletePage({ ctx, input: { id: pageId } });

      expect(await read(tx, only.id)).toBeUndefined();
    });
  });
});
