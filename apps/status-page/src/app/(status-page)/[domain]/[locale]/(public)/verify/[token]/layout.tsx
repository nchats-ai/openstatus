import type { Metadata } from "next";
import type { Locale } from "next-intl";
import { getExtracted } from "next-intl/server";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getExtracted({ locale });
  return { title: t("Confirm subscription") };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
