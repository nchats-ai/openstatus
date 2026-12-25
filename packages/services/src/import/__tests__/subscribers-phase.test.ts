import { db, eq } from "@openstatus/db";
import { page, pageComponent, pageSubscriber } from "@openstatus/db/src/schema";
import type { PhaseResult } from "@openstatus/importers";
import { beforeAll, describe, expect, test } from "vitest";

import {
  createWorkspaceFixture,
  makeUserCtx,
  withTestTransaction,
} from "../../../test/helpers";
import type { DB, DrizzleTx, ServiceContext } from "../../context";
import { writeSubscribersPhase } from "../phase-writers";

const TEST_PREFIX = "svc-import-subscribers-test";
const EMAIL = `${TEST_PREFIX}@example.com`;

let teamCtx: ServiceContext;

beforeAll(async () => {
  const team = (await createWorkspaceFixture("team")).workspace;
  teamCtx = makeUserCtx(team, { userId: 1 });
});

async function seed(tx: DrizzleTx) {
  const pageRow = await tx
    .insert(page)
    .values({
      workspaceId: teamCtx.workspace.id,
      title: `${TEST_PREFIX}-page`,
      description: "",
      slug: `${TEST_PREFIX}-page-slug`,
      customDomain: "",
    })
    .returning()
    .get();
  const component = await tx
    .insert(pageComponent)
    .values({
      workspaceId: teamCtx.workspace.id,
      pageId: pageRow.id,
      name: `${TEST_PREFIX}-component`,
      type: "static",
    })
    .returning()
    .get();
  return { pageId: pageRow.id, componentId: component.id };
}

async function importSubscriber(
  tx: DB,
  pageId: number,
  sourceComponentIds: string[],
  componentIdMap: Map<string, number>,
) {
  const phase: PhaseResult = {
    phase: "subscribers",
    status: "completed",
    resources: [
      {
        sourceId: "sub_1",
        name: EMAIL,
        status: "created",
        data: { email: EMAIL, pageId, confirmed: true, sourceComponentIds },
      },
    ],
  };
  await writeSubscribersPhase(
    { ctx: { ...teamCtx, db: tx }, tx, provider: "statuspage" },
    phase,
    pageId,
    componentIdMap,
  );
  const [resource] = phase.resources;
  return { status: resource?.status, error: resource?.error };
}

async function subscribers(tx: DB, pageId: number) {
  const rows = await tx.query.pageSubscriber.findMany({
    where: eq(pageSubscriber.pageId, pageId),
    with: { components: true },
  });
  return rows.map((r) => r.components.map((c) => c.pageComponentId));
}

describe("writeSubscribersPhase chosen services", () => {
  test("does not import as whole-page somebody whose services were not imported", async () => {
    await withTestTransaction(async (tx) => {
      const { pageId } = await seed(tx);

      const resource = await importSubscriber(tx, pageId, ["src_a"], new Map());

      expect(resource.status).toBe("failed");
      expect(resource.error).toBeTruthy();
      expect(await subscribers(tx, pageId)).toEqual([]);
    });
  });

  test("keeps the services that were imported", async () => {
    await withTestTransaction(async (tx) => {
      const { pageId, componentId } = await seed(tx);

      const resource = await importSubscriber(
        tx,
        pageId,
        ["src_a", "src_missing"],
        new Map([["src_a", componentId]]),
      );

      expect(resource.status).toBe("created");
      expect(resource.error).toBeTruthy();
      expect(await subscribers(tx, pageId)).toEqual([[componentId]]);
    });
  });

  test("links once two source services that became one component", async () => {
    await withTestTransaction(async (tx) => {
      const { pageId, componentId } = await seed(tx);

      const resource = await importSubscriber(
        tx,
        pageId,
        ["src_a", "src_b"],
        new Map([
          ["src_a", componentId],
          ["src_b", componentId],
        ]),
      );

      expect(resource).toEqual({ status: "created", error: undefined });
      expect(await subscribers(tx, pageId)).toEqual([[componentId]]);
    });
  });

  // Outside a test transaction: what matters is what the writer commits.
  test("leaves no subscriber behind when a link cannot be written", async () => {
    const slug = `${TEST_PREFIX}-atomic-slug`;
    const clean = () => db.delete(page).where(eq(page.slug, slug));
    await clean();
    const { id: pageId } = await db
      .insert(page)
      .values({
        workspaceId: teamCtx.workspace.id,
        title: `${TEST_PREFIX}-atomic`,
        description: "",
        slug,
        customDomain: "",
      })
      .returning()
      .get();

    try {
      // no page component has this id, so the link breaks its foreign key
      const resource = await importSubscriber(
        db,
        pageId,
        ["src_a"],
        new Map([["src_a", 2_147_483_000]]),
      );

      expect(resource.status).toBe("failed");
      expect(await subscribers(db, pageId)).toEqual([]);
    } finally {
      await db.delete(pageSubscriber).where(eq(pageSubscriber.pageId, pageId));
      await clean();
    }
  });

  test("imports a whole-page subscriber as one", async () => {
    await withTestTransaction(async (tx) => {
      const { pageId } = await seed(tx);

      const resource = await importSubscriber(tx, pageId, [], new Map());

      expect(resource.status).toBe("created");
      expect(await subscribers(tx, pageId)).toEqual([[]]);
    });
  });

  test("does not narrow a whole-page subscriber on a second import", async () => {
    await withTestTransaction(async (tx) => {
      const { pageId, componentId } = await seed(tx);
      await importSubscriber(tx, pageId, [], new Map());

      const resource = await importSubscriber(
        tx,
        pageId,
        ["src_a"],
        new Map([["src_a", componentId]]),
      );

      expect(resource.status).toBe("skipped");
      expect(await subscribers(tx, pageId)).toEqual([[]]);
    });
  });
});
