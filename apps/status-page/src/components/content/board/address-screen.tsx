"use client";

import { NextIntlClientProvider, useExtracted } from "next-intl";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { Suspense, useEffect, useState } from "react";

import { ThemeProvider } from "@/components/themes/theme-provider";
import { useAddressLocale, useLocaleHome } from "@/hooks/use-locale-home";
import type { Locale } from "@/i18n/config";
import {
  type AddressMessages,
  loadAddressMessages,
} from "@/lib/address-messages";
import { SOURCE_URL } from "@/lib/source-url";

import { BoardBrand, BoardFoot, BoardTop } from "./chrome";
import { BoardMain, BoardShell } from "./shell";

/** The visitor's own light or dark, where no page layout is around to set it. */
export function AddressTheme({ children }: { children: React.ReactNode }) {
  return (
    <NuqsAdapter>
      <Suspense>
        <ThemeProvider attribute="class" enableSystem disableTransitionOnChange>
          {children}
        </ThemeProvider>
      </Suspense>
    </NuqsAdapter>
  );
}

/**
 * Fixed words and the logo, in the language of the address, for a screen that
 * knows nothing of any page. It sits above the `[locale]` segment, so it loads
 * its own messages, unless its route gives them.
 */
export function AddressScreen({
  initial,
  children,
}: {
  initial?: AddressMessages;
  children: React.ReactNode;
}) {
  const home = useLocaleHome();
  const locale = useAddressLocale();
  const [loaded, setLoaded] = useState(initial);
  const given = initial?.locale === locale;

  useEffect(() => {
    if (given) return;
    let current = true;
    void loadAddressMessages(locale).then((result) => {
      if (current) setLoaded(result);
    });
    return () => {
      current = false;
    };
  }, [locale, given]);

  if (!loaded) return <BoardShell />;

  return (
    <NextIntlClientProvider
      locale={loaded.locale}
      messages={loaded.messages}
      timeZone="UTC"
    >
      <AddressBoard home={home} locale={loaded.locale}>
        {children}
      </AddressBoard>
    </NextIntlClientProvider>
  );
}

function AddressBoard({
  home,
  locale,
  children,
}: {
  home: string;
  locale: Locale;
  children: React.ReactNode;
}) {
  const t = useExtracted();
  const [year] = useState(() => new Date().getUTCFullYear());

  return (
    <BoardShell lang={locale}>
      <BoardTop>
        <BoardBrand href={home} tag={t("Status")} />
      </BoardTop>
      <BoardMain>{children}</BoardMain>
      <BoardFoot
        owner={`© ${year} nchats`}
        siteHref="https://nchats.ai"
        siteLabel="nchats.ai"
        sourceHref={SOURCE_URL}
        sourceLabel={t("Source code")}
      />
    </BoardShell>
  );
}
