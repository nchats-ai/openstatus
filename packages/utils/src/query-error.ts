/** How far a chain of causes is followed, so that a looping one ends. */
export const MAX_CAUSE_DEPTH = 10;

// Matched on the fields: in an app's bundle the class is another one.
function findFailedQuery(error: unknown): Error | undefined {
  let e = error;
  for (let depth = 0; depth < MAX_CAUSE_DEPTH; depth++) {
    if (!(e instanceof Error)) return;
    if ("query" in e && "params" in e) return e;
    e = e.cause;
  }
}

/**
 * Whether the error is, or was caused by, a failed query. Its message and stack
 * quote the SQL and the parameters, a reader's address among them.
 */
export function isQueryError(error: unknown): boolean {
  return findFailedQuery(error) !== undefined;
}

/** For a log: what the database said, in place of a failed query. */
export function withoutQueryParams(error: unknown): unknown {
  const failed = findFailedQuery(error);
  if (!failed) return error;
  return failed.cause ?? new Error("Database query failed");
}
