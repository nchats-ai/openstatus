"use client";

import { usePathnamePrefix } from "@/hooks/use-pathname-prefix";

/** The home of this status page, which may live under a path. */
export function useHomeHref() {
  return `/${usePathnamePrefix()}`;
}
