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
