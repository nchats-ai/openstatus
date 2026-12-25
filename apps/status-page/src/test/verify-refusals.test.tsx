import type { StatusPageAppRouter } from "@openstatus/api/src/status-page";
import type * as ReactQuery from "@tanstack/react-query";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TRPCClientError, createTRPCClient } from "@trpc/client";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, test, vi } from "vitest";

import VerifyPage from "@/app/(status-page)/[domain]/[locale]/(public)/verify/[token]/page";
import { TRPCProvider } from "@/lib/trpc/client";

import { navigationState } from "./next-navigation.mock";

// a static render runs no effect, so the confirmation's failure is given
const confirmation = vi.hoisted(() => ({ error: new Error("unset") }));
vi.mock("@tanstack/react-query", async (importOriginal) => ({
  ...(await importOriginal<typeof ReactQuery>()),
  useMutation: () => ({
    mutate: () => {},
    error: confirmation.error,
    isError: true,
    isSuccess: false,
  }),
}));

const DEAD_LINK = "This link no longer works";
const TRY_LATER = "It could not be confirmed right now";
const RETRY = "Try again";
const HOME = "See the current status";

function render() {
  const queryClient = new QueryClient();
  return renderToStaticMarkup(
    <QueryClientProvider client={queryClient}>
      <TRPCProvider
        trpcClient={createTRPCClient<StatusPageAppRouter>({ links: [] })}
        queryClient={queryClient}
      >
        <VerifyPage />
      </TRPCProvider>
    </QueryClientProvider>,
  );
}

describe("the verify page", () => {
  beforeEach(() => {
    navigationState.params = { domain: "acme", token: "not-a-token" };
  });

  test("says the link does not work when it is not a token", () => {
    confirmation.error = TRPCClientError.from({
      error: {
        code: -32600,
        message: "Invalid input",
        data: {
          code: "BAD_REQUEST",
          httpStatus: 400,
          zodError: { errors: [] },
        },
      },
    });
    const html = render();
    expect(html).toContain(DEAD_LINK);
    expect(html).not.toContain(TRY_LATER);
    expect(html).not.toContain(RETRY);
  });

  test("offers to try again, then the way home, after a failure", () => {
    confirmation.error = TRPCClientError.from(new Error("Failed to fetch"));
    const html = render();
    expect(html).toContain(TRY_LATER);
    expect(html).not.toContain(DEAD_LINK);
    expect(html.indexOf(RETRY)).toBeGreaterThan(-1);
    expect(html.indexOf(RETRY)).toBeLessThan(html.indexOf(HOME));
  });
});
