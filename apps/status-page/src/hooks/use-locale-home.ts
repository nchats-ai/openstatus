"use client";

import { useSyncExternalStore } from "react";

import { localeHome } from "@/lib/page-address";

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
