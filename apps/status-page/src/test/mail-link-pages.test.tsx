// The pages the links of an e-mail open: mail scanners open every link, so
// nothing may be written before the reader presses the button.
import type { StatusPageAppRouter } from "@openstatus/api/src/status-page";
import type * as ReactQuery from "@tanstack/react-query";
import {
  QueryClient,
  QueryClientProvider,
  type QueryKey,
} from "@tanstack/react-query";
import { createTRPCClient } from "@trpc/client";
import { createTRPCOptionsProxy } from "@trpc/tanstack-react-query";
import type * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, test, vi } from "vitest";

import UnsubscribePage from "@/app/(status-page)/[domain]/[locale]/(public)/unsubscribe/[token]/page";
import VerifyPage from "@/app/(status-page)/[domain]/[locale]/(public)/verify/[token]/page";
import type * as Button from "@/components/content/board/button";
import { TRPCProvider } from "@/lib/trpc/client";

import { navigationState } from "./next-navigation.mock";

const slug = "acme";
const token = "0b8f3c1e-6f0e-4a53-9d3e-2f3f0d9b7a11";

type ButtonProps = React.ComponentProps<typeof Button.BoardButton>;

const seen = vi.hoisted(() => ({
  write: vi.fn(),
  isPending: false,
  buttons: [] as ButtonProps[],
}));

// a static render runs no effect, so they are run as the page renders
vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof React>()),
  useEffect: (effect: React.EffectCallback) => void effect(),
}));
vi.mock("@tanstack/react-query", async (importOriginal) => ({
  ...(await importOriginal<typeof ReactQuery>()),
  useMutation: () => ({
    mutate: seen.write,
    error: null,
    isError: false,
    isPending: seen.isPending,
    isSuccess: false,
  }),
}));
vi.mock("@/components/content/board/button", async (importOriginal) => {
  const original = await importOriginal<typeof Button>();
  return {
    ...original,
    BoardButton: (props: ButtonProps) => {
      seen.buttons.push(props);
      return original.BoardButton(props);
    },
  };
});

function open(page: React.ReactNode) {
  const queryClient = new QueryClient();
  const trpcClient = createTRPCClient<StatusPageAppRouter>({ links: [] });
  const trpc = createTRPCOptionsProxy<StatusPageAppRouter>({
    client: trpcClient,
    queryClient,
  });
  const subscriberKey: QueryKey = trpc.statusPage.getSubscriberByToken.queryKey(
    { token, domain: slug },
  );
  queryClient.setQueryData(subscriberKey, {
    pageName: "Acme",
    maskedEmail: "a***@acme.com",
  });
  return renderToStaticMarkup(
    <QueryClientProvider client={queryClient}>
      <TRPCProvider trpcClient={trpcClient} queryClient={queryClient}>
        {page}
      </TRPCProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  navigationState.params = { domain: slug, token };
  seen.write.mockReset();
  seen.isPending = false;
  seen.buttons = [];
});

describe.each([
  {
    name: "confirmation",
    page: <VerifyPage />,
    asks: "Confirm your subscription",
    button: "Confirm subscription",
    sends: { slug, token },
  },
  {
    name: "unsubscribe",
    page: <UnsubscribePage />,
    asks: "Unsubscribe?",
    button: "Unsubscribe",
    sends: { token, domain: slug },
  },
])("the $name page", ({ page, asks, button, sends }) => {
  test("only asks when it opens", () => {
    expect(open(page)).toContain(asks);
    expect(seen.write).not.toHaveBeenCalled();
  });

  test("writes when its button is pressed", () => {
    open(page);
    expect(seen.buttons).toHaveLength(1);
    const [{ children, onClick }] = seen.buttons;
    expect(children).toBe(button);
    onClick?.({} as React.MouseEvent<HTMLButtonElement>);
    expect(seen.write.mock.calls).toEqual([[sends]]);
  });

  test("takes no second press while it writes", () => {
    seen.isPending = true;
    expect(open(page)).toMatch(/<button[^>]* aria-disabled="true"/);
  });
});

test("the confirmation page's button says it is under way", () => {
  seen.isPending = true;
  expect(open(<VerifyPage />)).toContain("Confirming your subscription…");
});
