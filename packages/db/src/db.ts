import { drizzle } from "drizzle-orm/libsql/http";

import { env } from "../env.mjs";
import * as schema from "./schema";

/** A longer timer fires at once. */
const MAX_TIMER_MS = 2 ** 31 - 1;

/** What `DATABASE_REQUEST_TIMEOUT_MS` says; undefined where it is not set. */
function requestLimit() {
  const setting = env.DATABASE_REQUEST_TIMEOUT_MS;
  if (!setting) return undefined;
  const limit = Number(setting);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_TIMER_MS) {
    throw new Error(
      `DATABASE_REQUEST_TIMEOUT_MS must be a whole number from 1 to ${MAX_TIMER_MS}, not "${setting}"`,
    );
  }
  return limit;
}

/**
 * The client runs a fixed number of requests at once, so requests that never
 * end would keep every later one waiting, even after the database is back.
 *
 * The request is taken apart because Next's `fetch` copies a `Request`, and a
 * copy hears the signal only while the one it was copied from is in memory.
 */
function fetchWithin(timeoutMs: number) {
  return async (request: Request) =>
    fetch(request.url, {
      method: request.method,
      headers: request.headers,
      body: request.body ? await request.arrayBuffer() : undefined,
      signal: AbortSignal.timeout(timeoutMs),
    });
}

const limit = requestLimit();

export const db = drizzle({
  connection: {
    url: env.DATABASE_URL,
    authToken: env.DATABASE_AUTH_TOKEN,
    fetch: limit ? fetchWithin(limit) : undefined,
  },
  schema,
});
