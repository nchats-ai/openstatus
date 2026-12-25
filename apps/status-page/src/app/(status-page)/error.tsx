"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

import {
  AddressScreen,
  AddressTheme,
} from "@/components/content/board/address-screen";
import { AddressLoadError } from "@/components/content/board/load-error";

/** A status page whose own read failed: nothing of it is known here. */
export default function StatusPageError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <AddressTheme>
      <AddressScreen>
        <AddressLoadError onRetry={retry} />
      </AddressScreen>
    </AddressTheme>
  );
}
