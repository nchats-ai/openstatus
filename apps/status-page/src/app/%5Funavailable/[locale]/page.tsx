import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getExtracted, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";

import {
  AddressScreen,
  AddressTheme,
} from "@/components/content/board/address-screen";
import { routing } from "@/i18n/routing";

import { Unavailable } from "./client";

// rendered per request, as the theme reads the address
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const t = await getExtracted({ locale });
  return {
    title: { absolute: t("The status could not be loaded right now") },
    robots: { index: false, follow: false },
  };
}

/**
 * What the proxy shows when a page could not be looked up. It runs when nothing
 * can be read, so it reads nothing.
 */
export default async function Page({ params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const messages = (await import(`../../../../messages/${locale}.json`))
    .default;

  return (
    <AddressTheme>
      <AddressScreen initial={{ locale, messages }}>
        <Unavailable />
      </AddressScreen>
    </AddressTheme>
  );
}
