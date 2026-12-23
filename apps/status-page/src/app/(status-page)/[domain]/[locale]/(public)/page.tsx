import type { Metadata } from "next";
import type { SearchParams } from "nuqs/server";

import { statusPageAlternatesMetadata } from "@/lib/alternates-metadata";

import { Client } from "./client";
import { embedSearchParamsCache } from "./search-params";

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ domain: string }>;
  searchParams: Promise<SearchParams>;
}): Promise<Metadata> {
  const { embed } = await embedSearchParamsCache.parse(searchParams);
  if (embed.mode) {
    return { robots: { index: false, follow: false } };
  }
  const { domain } = await params;
  return statusPageAlternatesMetadata({ domain, translated: true });
}

// NOTE: if we ever add a server component that reads embed state without
// receiving `searchParams` as a prop, populate the cache here:
//   await embedSearchParamsCache.parse(searchParams);
// `generateMetadata` already parses per-request, so the client tree doesn't
// need it for SSR correctness (nuqs reads the URL directly on both sides).
export default function Page() {
  return <Client />;
}
