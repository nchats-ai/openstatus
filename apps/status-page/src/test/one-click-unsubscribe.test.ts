// What a mail service, or a scanner, gets from the address in the
// `List-Unsubscribe` header of a subscriber's e-mail (RFC 8058).
import { NotFoundError } from "@openstatus/services";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const unsubscribe = vi.hoisted(() => vi.fn());

vi.mock("@openstatus/services/page-subscriber", () => ({
  unsubscribeSubscriber: unsubscribe,
}));

const route = await import("@/app/api/unsubscribe/[token]/route");

const TOKEN = "0b9f1c3e-5d1a-4c55-9d53-0f4c1f6f1a01";
const FORM = "application/x-www-form-urlencoded";
const ONE_CLICK = "List-Unsubscribe=One-Click";

const multipart = () => {
  const form = new FormData();
  form.set("List-Unsubscribe", "One-Click");
  return form;
};

async function call(
  method: keyof typeof route & string,
  { token = TOKEN, ...init }: { token?: string } & BodyInitOptions = {},
) {
  const handler = route[method] as typeof route.POST;
  const response = await handler(
    new NextRequest(`https://status.acme.com/api/unsubscribe/${token}`, {
      method,
      ...init,
    }),
    { params: Promise.resolve({ token }) },
  );
  return {
    status: response.status,
    headers: Object.fromEntries(response.headers),
    body: await response.text(),
  };
}
type BodyInitOptions = {
  body?: string | FormData;
  headers?: Record<string, string>;
};

const urlencoded = { body: ONE_CLICK, headers: { "Content-Type": FORM } };

const logged = () =>
  (["log", "info", "warn", "error"] as const).flatMap((level) =>
    vi.mocked(console[level]).mock.calls.flat().map(String),
  );

beforeEach(() => {
  unsubscribe.mockReset().mockResolvedValue(undefined);
  for (const level of ["log", "info", "warn", "error"] as const) {
    vi.spyOn(console, level).mockImplementation(() => {});
  }
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("a one-click request", () => {
  test.each([
    ["form-urlencoded", urlencoded],
    [
      "form-urlencoded with a charset",
      { ...urlencoded, headers: { "Content-Type": `${FORM}; charset=UTF-8` } },
    ],
    ["multipart", { body: multipart() }],
  ])("as %s ends the subscription of its token", async (_, init) => {
    expect((await call("POST", init)).status).toBe(200);
    expect(unsubscribe.mock.calls).toEqual([[{ input: { token: TOKEN } }]]);
  });

  test("gets one answer, whatever its token is", async () => {
    const valid = await call("POST", urlencoded);
    const again = await call("POST", urlencoded);
    unsubscribe.mockRejectedValue(new NotFoundError("page_subscriber"));
    const unknown = await call("POST", urlencoded);
    const malformed = await call("POST", { ...urlencoded, token: "nope" });
    const lineEnd = await call("POST", {
      ...urlencoded,
      body: `${ONE_CLICK}\r\n`,
    });

    expect(valid.status).toBe(200);
    expect([again, unknown, malformed, lineEnd]).toEqual(Array(4).fill(valid));
    expect(unsubscribe).toHaveBeenCalledTimes(4);
    expect(logged()).toEqual([]);
  });

  test("is not cached, sets no cookie and is no other site's to read", async () => {
    const { headers } = await call("POST", {
      ...urlencoded,
      headers: { ...urlencoded.headers, Origin: "https://other.example.com" },
    });
    expect(headers).toEqual({
      "cache-control": "no-store",
      "content-type": "application/json",
    });
  });

  test("that cannot be carried out is to be sent again, and logs no token", async () => {
    unsubscribe.mockRejectedValue(
      new Error(`Failed query: select … params: ${TOKEN}`),
    );
    const { status, body } = await call("POST", urlencoded);
    expect(status).toBe(500);
    expect(body).not.toContain(TOKEN);
    expect(logged()).toEqual(["One-click unsubscribe failed:", "Error"]);
  });
});

describe("has no effect", () => {
  afterEach(() => {
    expect(unsubscribe).not.toHaveBeenCalled();
    expect(logged()).toEqual([]);
  });

  test.each(["GET", "HEAD", "OPTIONS", "PUT", "PATCH", "DELETE"] as const)(
    "%s",
    async (method) => {
      const { status, headers, body } = await call(method);
      expect({ status, headers, body }).toEqual({
        status: 405,
        headers: { allow: "POST", "cache-control": "no-store" },
        body: "",
      });
    },
  );

  test.each([
    ["no body", {}],
    ["an empty form", { ...urlencoded, body: "" }],
    ["another value", { ...urlencoded, body: "List-Unsubscribe=No" }],
    ["another field", { ...urlencoded, body: "a=One-Click" }],
    [
      "another encoding",
      { body: ONE_CLICK, headers: { "Content-Type": "text/plain" } },
    ],
    [
      "a malformed multipart form",
      {
        body: ONE_CLICK,
        headers: { "Content-Type": "multipart/form-data; boundary=x" },
      },
    ],
    [
      "a body over the limit",
      { ...urlencoded, body: `${ONE_CLICK}&a=${"a".repeat(4096)}` },
    ],
  ])("a POST with %s, for any token", async (_, init) => {
    const known = await call("POST", init);
    expect(known.status).toBe(400);
    expect(await call("POST", { ...init, token: "nope" })).toEqual(known);
  });

  test("a body over the limit is not read to its end", async () => {
    let pulled = 0;
    const endless = new ReadableStream({
      pull(controller) {
        pulled += 1;
        controller.enqueue(new Uint8Array(1024));
      },
    });
    const response = await route.POST(
      new NextRequest(`https://status.acme.com/api/unsubscribe/${TOKEN}`, {
        method: "POST",
        headers: { "Content-Type": FORM },
        body: endless,
        duplex: "half",
      }),
      { params: Promise.resolve({ token: TOKEN }) },
    );
    expect(response.status).toBe(400);
    expect(pulled).toBeLessThan(10);
  });
});
