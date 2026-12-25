"use client";

import { SoloLoadError } from "@/components/content/board/load-error";

/** Its address is still the one the visitor asked for. */
export function Unavailable() {
  return <SoloLoadError onRetry={() => window.location.reload()} />;
}
