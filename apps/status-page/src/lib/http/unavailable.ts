import { NextResponse } from "next/server";

const RETRY_AFTER_SECONDS = 30;
const MESSAGE = "Service Unavailable";

/** The page may be back at any moment, so nobody keeps the word that it is not. */
export const UNAVAILABLE = {
  status: 503,
  headers: {
    "Cache-Control": "no-store",
    "Retry-After": String(RETRY_AFTER_SECONDS),
    Vary: "Accept",
  },
};

/** For a program whose request met a failed read. */
export function unavailable(kind: "json" | "text") {
  return kind === "json"
    ? NextResponse.json({ error: MESSAGE }, UNAVAILABLE)
    : new NextResponse(MESSAGE, {
        ...UNAVAILABLE,
        headers: {
          ...UNAVAILABLE.headers,
          "Content-Type": "text/plain; charset=utf-8",
        },
      });
}
