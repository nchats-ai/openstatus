import { expect, test } from "vitest";

import { isQueryError, withoutQueryParams } from "./query-error";

const database = new Error("SQLITE_BUSY: database is locked");
const query = Object.assign(
  new Error("Failed query: insert … params: reader@example.com", {
    cause: database,
  }),
  { query: "insert …", params: ["reader@example.com"] },
);

test("a failed query is what the database said, however deep it is", () => {
  expect(withoutQueryParams(query)).toBe(database);
  expect(withoutQueryParams(new Error("outer", { cause: query }))).toBe(
    database,
  );
});

test("a failed query without a cause names nothing of it", () => {
  const bare = Object.assign(new Error("params: reader@example.com"), {
    query: "insert …",
    params: ["reader@example.com"],
  });
  expect(String(withoutQueryParams(bare))).toBe("Error: Database query failed");
});

test("a chain of causes that loops ends", () => {
  const first = new Error("first");
  first.cause = new Error("second", { cause: first });

  expect(isQueryError(first)).toBe(false);
  expect(withoutQueryParams(first)).toBe(first);
});

test("anything else is left as it is", () => {
  const other = new Error("boom", { cause: { err: "x" } });
  expect(withoutQueryParams(other)).toBe(other);
  expect(withoutQueryParams("boom")).toBe("boom");
});
