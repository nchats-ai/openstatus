import type { AppRouter } from "@openstatus/api";
import { isTRPCClientError } from "@trpc/client";

/** TanStack's own number of retries in the browser. */
const MAX_RETRIES = 3;

/** Statuses that answer the request itself: asking again changes nothing. */
const FINAL_STATUSES: readonly number[] = [400, 404];

/** A network failure or a server error may pass; a refused read will not. */
export function retryRead(failureCount: number, error: Error) {
  const status = isTRPCClientError<AppRouter>(error)
    ? error.data?.httpStatus
    : undefined;
  if (status !== undefined && FINAL_STATUSES.includes(status)) return false;
  return failureCount < MAX_RETRIES;
}
