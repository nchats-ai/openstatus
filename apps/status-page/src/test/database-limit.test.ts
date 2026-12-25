// The time limit next.config.ts gives this app's database client.
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import nextConfig from "../../next.config";

const LIMIT_MS = 100;
/** More than the client sends at once. */
const MANY = 45;

const EMPTY_ANSWER = JSON.stringify({
  baton: null,
  base_url: null,
  results: [
    {
      type: "ok",
      response: {
        type: "execute",
        result: {
          cols: [],
          rows: [],
          affected_row_count: 0,
          last_insert_rowid: null,
        },
      },
    },
    { type: "ok", response: { type: "close" } },
  ],
});

/** How long the database takes to answer; null for never. */
let answersAfterMs: number | null;
let received: number;
let lastBody: string;

const server = createServer((request, response) => {
  received += 1;
  lastBody = "";
  request.setEncoding("utf8");
  request.on("data", (part: string) => {
    lastBody += part;
  });
  if (answersAfterMs === null) return;
  setTimeout(() => {
    response.setHeader("Content-Type", "application/json");
    response.end(EMPTY_ANSWER);
  }, answersAfterMs);
});

async function connect(limit?: number | string) {
  vi.stubEnv("DATABASE_REQUEST_TIMEOUT_MS", limit?.toString());
  vi.resetModules();
  const { db, sql } = await import("@openstatus/db");
  return () => db.run(sql`select 1`);
}

beforeEach(async () => {
  received = 0;
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });
  const { port } = server.address() as AddressInfo;
  vi.stubEnv("DATABASE_URL", `http://127.0.0.1:${port}`);
});

afterEach(async () => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
});

describe("the database client", () => {
  test("gives up on requests that hang, so that it works once the database does", async () => {
    answersAfterMs = null;
    const query = await connect(LIMIT_MS);
    const hung = await Promise.allSettled(Array.from({ length: MANY }, query));
    expect(new Set(hung.map(({ status }) => status))).toEqual(
      new Set(["rejected"]),
    );
    // none of them is sent a second time
    expect(received).toBe(MANY);

    answersAfterMs = 0;
    await expect(query()).resolves.toMatchObject({ rows: [] });
  });

  // Next's fetch copies a Request, and a copy can lose its signal
  test("hands its limit straight to fetch", async () => {
    answersAfterMs = 0;
    const query = await connect(LIMIT_MS);
    const sent = vi.spyOn(globalThis, "fetch");
    await query();
    expect(sent.mock.calls).toEqual([
      [
        expect.stringMatching(/^http:/),
        expect.objectContaining({
          method: "POST",
          signal: expect.any(AbortSignal),
        }),
      ],
    ]);
    expect(lastBody).toContain("select 1");
  });

  test.each(["0", "-5", "1.5", "5s", "soon", " ", "3000000000"])(
    'refuses a limit of "%s" as it loads',
    async (limit) => {
      await expect(connect(limit)).rejects.toThrow(
        /^DATABASE_REQUEST_TIMEOUT_MS must be a whole number/,
      );
    },
  );

  test("takes an empty limit for none", async () => {
    answersAfterMs = 0;
    const query = await connect("");
    await expect(query()).resolves.toMatchObject({ rows: [] });
  });

  test("waits for a slow answer where no limit is set", async () => {
    answersAfterMs = 2 * LIMIT_MS;
    const query = await connect();
    await expect(query()).resolves.toMatchObject({ rows: [] });
  });

  test("has a limit in this app", async () => {
    expect(nextConfig.env?.DATABASE_REQUEST_TIMEOUT_MS).toBe("5000");
  });
});
