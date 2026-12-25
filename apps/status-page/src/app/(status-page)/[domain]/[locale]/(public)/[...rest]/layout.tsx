import type { Metadata } from "next";
import type { Locale } from "next-intl";

import { notFoundTitle } from "@/lib/not-found-title";

// a page that answers notFound() loses its own metadata, a layout keeps it
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return { title: await notFoundTitle(locale) };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
