/**
 * A failed query's message quotes its parameters, a reader's address among
 * them. For a log, take what the database said instead. Matched on the fields:
 * in an app's bundle the class is another one.
 */
export function withoutQueryParams(error: unknown): unknown {
  for (let e = error; e instanceof Error; e = e.cause) {
    if ("query" in e && "params" in e) {
      return e.cause ?? new Error("Database query failed");
    }
  }
  return error;
}
