import type { AppRouter } from "@openstatus/api";
import { isTRPCClientError } from "@trpc/client";

/** Which of the server's refusals this error is, if it is one. */
export function refusalOf(error: unknown) {
  return isTRPCClientError<AppRouter>(error)
    ? (error.data?.refusal ?? null)
    : null;
}

/**
 * Whether the link itself is dead: the server does not know it, or it is not an
 * address the server takes (input validation, before any lookup). A service that
 * cannot parse a stored row also answers 400 with the same shape.
 */
export function isDeadLink(error: unknown) {
  if (refusalOf(error) === "not-found") return true;
  return (
    isTRPCClientError<AppRouter>(error) &&
    error.data?.httpStatus === 400 &&
    !!error.data.zodError
  );
}
