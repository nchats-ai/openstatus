"use client";

import { useParams } from "next/navigation";
import { useSyncExternalStore } from "react";

import { addressLocale, localeHome } from "@/lib/page-address";

const subscribe = () => () => {};

/** "Home" for screens without a page to ask; see `localeHome`. */
export function useLocaleHome() {
  return useSyncExternalStore(
    subscribe,
    () => localeHome(window.location.pathname),
    // the server only sees the rewritten path
    () => "/",
  );
}

/** The language of such a screen; see `addressLocale`. */
export function useAddressLocale() {
  const params = useParams<{ locale?: string }>();
  return addressLocale(useLocaleHome(), params?.locale);
}
