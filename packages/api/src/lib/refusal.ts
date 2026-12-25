import { TRPCError } from "@trpc/server";

/** What a public page says in its own words, whatever the error's message. */
export type RefusalReason = "link-expired" | "not-found";

class Refusal extends Error {
  constructor(
    readonly reason: RefusalReason,
    message: string,
  ) {
    super(message);
  }
}

export function refusal(
  code: TRPCError["code"],
  reason: RefusalReason,
  message: string,
): TRPCError {
  return new TRPCError({ code, message, cause: new Refusal(reason, message) });
}

export function refusalReason(cause: unknown): RefusalReason | null {
  return cause instanceof Refusal ? cause.reason : null;
}
