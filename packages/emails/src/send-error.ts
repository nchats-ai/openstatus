const ADDRESS = /[^\s<>"'`(),;:]+@[^\s<>"'`(),;:]+/g;

/** A failed send, for a log: the provider's message may quote an address. */
export function sendErrorText(error: unknown): string {
  const { name, message } = Object(error) as {
    name?: unknown;
    message?: unknown;
  };
  return `${name ?? "Error"}: ${message ?? "no message"}`.replace(
    ADDRESS,
    "[address]",
  );
}

/** No try got a clear answer: the e-mail may have been sent. */
export class SendAnswerLostError extends Error {
  override name = "SendAnswerLostError";

  constructor() {
    super("The e-mail service's answer was lost");
  }
}

/**
 * True when the service turned the e-mail down. Its own failure (500 and above)
 * and a request that broke, which has no status, do not say whether it was sent.
 */
export function isRefusal(error: unknown): boolean {
  const { statusCode } = Object(error) as { statusCode?: unknown };
  return typeof statusCode === "number" && statusCode < 500;
}

/** True while the service still handles an earlier try with the same key. */
export function isStillInProgress(error: unknown): boolean {
  const { name } = Object(error) as { name?: unknown };
  return name === "concurrent_idempotent_requests";
}
