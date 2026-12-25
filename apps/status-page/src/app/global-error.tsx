"use client";

import { useMediaQuery } from "@openstatus/ui/hooks/use-media-query";
import { cn } from "@openstatus/ui/lib/utils";
import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

import { AddressScreen } from "@/components/content/board/address-screen";
import { AddressLoadError } from "@/components/content/board/load-error";
import { useAddressLocale } from "@/hooks/use-locale-home";

import { boardFonts } from "./fonts";

import "./globals.css";

// Rendered in place of the root layout, so nothing from it (NuqsAdapter, tRPC,
// theme) exists here, or this page throws too.
export default function GlobalError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  const locale = useAddressLocale();
  const dark = useMediaQuery("(prefers-color-scheme: dark)");

  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang={locale} className={dark ? "dark" : undefined}>
      <body className={cn(boardFonts, "antialiased")}>
        <AddressScreen>
          <AddressLoadError onRetry={retry} />
        </AddressScreen>
      </body>
    </html>
  );
}
