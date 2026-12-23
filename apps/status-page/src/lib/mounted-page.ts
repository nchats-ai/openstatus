import type { Page } from "@openstatus/db/src/schema";
import {
  getPublicStatusPageOwner,
  getPublicStatusPageRow,
  listPublicStatusPagesByDomain,
  type PublicStatusPageAtDomain,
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

/** The page of a host, then those under its paths, by the same rule. */
export async function listHostPages(
  host: string,
): Promise<PublicStatusPageAtDomain[]> {
  const addresses = [host, ...locales.map((locale) => `${host}/${locale}`)];
  const rows = await listPublicStatusPagesByDomain({
    input: { customDomains: addresses },
  });
  const at = (address: string) =>
    rows.find((row) => row.customDomain.toLowerCase() === address);

  const pages = addresses.map(at).filter((page) => page !== undefined);
  const owner = at(host);
  return owner
    ? pages.filter((page) => page.workspaceId === owner.workspaceId)
    : pages;
}
