import { expect, test } from "vitest";

import { withoutQueryParams } from "./query-error";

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

test("anything else is left as it is", () => {
  const other = new Error("boom", { cause: { err: "x" } });
  expect(withoutQueryParams(other)).toBe(other);
  expect(withoutQueryParams("boom")).toBe("boom");
});
