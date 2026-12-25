import { db, eq } from "@openstatus/db";
import {
  page,
  pageComponent,
  statusReport,
  statusReportsToPageComponents,
  statusReportUpdate,
} from "@openstatus/db/src/schema";
import {
  createPage,
  createPageComponent,
  createTestWorkspace,
} from "@openstatus/db/src/test/factories";
import { NextRequest } from "next/server.js";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import { appRouter } from "../root";
import { createInnerTRPCContext } from "../trpc";

let workspaceId: number;
let slug: string;
let componentId: number;
let createdAt: Date | null;

const caller = () =>
  appRouter.createCaller(
    createInnerTRPCContext({
      req: new NextRequest("http://rsc.internal"),
      session: null,
    }),
  );

beforeAll(async () => {
  const fixture = await createTestWorkspace();
  workspaceId = fixture.workspace.id;
  const _page = await createPage(workspaceId);
  slug = _page.slug;
  const component = await createPageComponent(workspaceId, _page.id);
  componentId = component.id;
  createdAt = component.createdAt;
});

afterAll(async () => {
  await db
    .delete(statusReport)
    .where(eq(statusReport.workspaceId, workspaceId));
  await db
    .delete(pageComponent)
    .where(eq(pageComponent.workspaceId, workspaceId));
  await db.delete(page).where(eq(page.workspaceId, workspaceId));
});

describe("statusPage and a component's creation", () => {
  test("get carries the creation date of each component", async () => {
    const result = await caller().statusPage.get({ slug });
    expect(result?.pageComponents.map((c) => c.createdAt)).toEqual([createdAt]);
    expect(
      result?.trackers.flatMap((t) =>
        t.type === "component" ? [t.component.createdAt] : [],
      ),
    ).toEqual([createdAt]);
  });

  test("getUptime has no data for the days before it", async () => {
    const [component] =
      (await caller().statusPage.getUptime({
        slug,
        pageComponentIds: [String(componentId)],
      })) ?? [];
    const statuses = component.data.map((d) => d.bar[0].status);
    expect(statuses.at(-1)).toBe("success");
    expect(new Set(statuses.slice(0, -1))).toEqual(new Set(["empty"]));
  });
});

describe("statusPage.getUptime and an outage after a component's creation", () => {
  const DAY_MS = 24 * 60 * 60 * 1000;

  test.each([
    ["UTC", 0],
    ["Asia/Tokyo", 9],
  ])("counts only the days since it, in %s", async (timeZone, hoursAhead) => {
    const offsetMs = hoursAhead * 60 * 60 * 1000;
    const today =
      Math.floor((Date.now() + offsetMs) / DAY_MS) * DAY_MS - offsetMs;
    const daysAgo = (days: number) => new Date(today - days * DAY_MS);

    const _page = await createPage(workspaceId, { defaultTimezone: timeZone });
    // ten days with today, one of them spent down
    const component = await createPageComponent(workspaceId, _page.id, {
      createdAt: daysAgo(9),
    });
    const report = await db
      .insert(statusReport)
      .values({
        workspaceId,
        pageId: _page.id,
        title: "Outage",
        status: "resolved",
      })
      .returning()
      .get();
    await db.insert(statusReportsToPageComponents).values({
      statusReportId: report.id,
      pageComponentId: component.id,
    });
    await db.insert(statusReportUpdate).values([
      {
        statusReportId: report.id,
        status: "investigating",
        message: "Down",
        date: daysAgo(5),
      },
      {
        statusReportId: report.id,
        status: "resolved",
        message: "Back",
        date: daysAgo(4),
      },
    ]);

    const [result] =
      (await caller().statusPage.getUptime({
        slug: _page.slug,
        pageComponentIds: [String(component.id)],
      })) ?? [];

    expect(result?.uptime).toBe("90%");
  });
});
