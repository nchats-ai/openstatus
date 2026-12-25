import {
  createPage,
  createTestWorkspace,
} from "@openstatus/db/src/test/factories";
import { createTRPCClient, httpLink, isTRPCClientError } from "@trpc/client";
import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { NextRequest } from "next/server.js";
import superjson from "superjson";
import { beforeAll, describe, expect, test } from "vitest";

import { type AppRouter } from "../root";
import { statusPageAppRouter } from "../status-page";
import { createInnerTRPCContext } from "../trpc";

let slug: string;

/** A browser's client, answered by the handler the status page mounts. */
const client = createTRPCClient<AppRouter>({
  links: [
    httpLink({
      url: "http://status.test/api/trpc/lambda",
      transformer: superjson,
      fetch: (url, init) => {
        const req = new NextRequest(String(url), {
          method: init?.method,
          headers: new Headers(init?.headers as HeadersInit),
          body: init?.body as string | undefined,
        });
        return fetchRequestHandler({
          endpoint: "/api/trpc/lambda",
          router: statusPageAppRouter,
          req,
          createContext: () => createInnerTRPCContext({ req, session: null }),
        });
      },
    }),
  ],
}).statusPage;

/** What the browser is told when a call is refused. */
async function refused(call: Promise<unknown>) {
  const error: unknown = await call.then(
    () => null,
    (reason: unknown) => reason,
  );
  if (!isTRPCClientError<AppRouter>(error)) {
    throw new Error("expected a refused call");
  }
  return { code: error.data?.code, refusal: error.data?.refusal };
}

beforeAll(async () => {
  const fixture = await createTestWorkspace();
  slug = (await createPage(fixture.workspace.id)).slug;
});

describe("a token that resolves to nothing, over HTTP", () => {
  const token = crypto.randomUUID();

  test("updateSubscription", async () => {
    expect(
      await refused(
        client.updateSubscription.mutate({
          slug,
          token,
          subscribeComponents: false,
          pageComponents: [],
        }),
      ),
    ).toEqual({ code: "NOT_FOUND", refusal: "not-found" });
  });

  test("unsubscribe", async () => {
    expect(
      await refused(client.unsubscribe.mutate({ token, domain: slug })),
    ).toEqual({ code: "BAD_REQUEST", refusal: "not-found" });
  });

  test("verifyEmail", async () => {
    expect(await refused(client.verifyEmail.mutate({ slug, token }))).toEqual({
      code: "NOT_FOUND",
      refusal: "not-found",
    });
  });
});
