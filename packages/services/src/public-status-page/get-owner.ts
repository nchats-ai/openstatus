import { page } from "@openstatus/db/src/schema";

import { dbOnlyContext, type DB, getReadDb } from "../context";
import { bySlugOrDomain } from "./internal";
import { PublicPageInput } from "./schemas";

/**
 * The workspace holding a host or slug, or `null`. Read raw: a row that no
 * longer parses still holds its address.
 */
export async function getPublicStatusPageOwner(args: {
  input: PublicPageInput;
  db?: DB;
}): Promise<{ workspaceId: number } | null> {
  const input = PublicPageInput.parse(args.input);
  const db = getReadDb(dbOnlyContext(args.db));
  const row = await db
    .select({ workspaceId: page.workspaceId })
    .from(page)
    .where(bySlugOrDomain(input.slug))
    .get();
  return row ?? null;
}
