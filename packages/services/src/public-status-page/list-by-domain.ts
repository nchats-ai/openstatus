import { inArray, sql } from "@openstatus/db";
import { page } from "@openstatus/db/src/schema";

import { dbOnlyContext, type DB, getReadDb } from "../context";
import { PublicPageDomainsInput } from "./schemas";

export type PublicStatusPageAtDomain = Pick<
  typeof page.$inferSelect,
  | "slug"
  | "customDomain"
  | "workspaceId"
  | "accessType"
  | "allowIndex"
  | "defaultLocale"
>;

/** The pages stored under one of these custom domains, in no given order. */
export async function listPublicStatusPagesByDomain(args: {
  input: PublicPageDomainsInput;
  db?: DB;
}): Promise<PublicStatusPageAtDomain[]> {
  const input = PublicPageDomainsInput.parse(args.input);
  const db = getReadDb(dbOnlyContext(args.db));
  return db
    .select({
      slug: page.slug,
      customDomain: page.customDomain,
      workspaceId: page.workspaceId,
      accessType: page.accessType,
      allowIndex: page.allowIndex,
      defaultLocale: page.defaultLocale,
    })
    .from(page)
    .where(inArray(sql`lower(${page.customDomain})`, input.customDomains))
    .all();
}
