import type { Page } from "@openstatus/db/src/schema";
import {
  getPublicStatusPageOwner,
  getPublicStatusPageRow,
} from "@openstatus/services/public-status-page";

import { locales } from "@/i18n/config";

import { splitPageAddress } from "./page-address";

/**
 * The page stored as `<host>/<segment>`, or null. When the host has a page, only
 * its workspace may add one: an address is free text another could type.
 */
export async function findMountedPage(
  host: string,
  segment: string,
): Promise<Page | null> {
  const address = `${host}/${segment}`;
  if (!splitPageAddress(address).path) return null;

  const mounted = await getPublicStatusPageRow({ input: { slug: address } });
  if (!mounted) return null;

  const owner = await getPublicStatusPageOwner({ input: { slug: host } });
  if (owner && owner.workspaceId !== mounted.workspaceId) return null;
  return mounted;
}

export async function listMountedPages(host: string): Promise<Page[]> {
  const pages = await Promise.all(
    locales.map((locale) => findMountedPage(host, locale)),
  );
  return pages.filter((page) => page !== null);
}
