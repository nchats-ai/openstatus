import type { StatusPageAppRouter } from "@openstatus/api/src/status-page";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TRPCClientError, createTRPCClient } from "@trpc/client";
import { createTRPCOptionsProxy } from "@trpc/tanstack-react-query";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, test } from "vitest";

import MaintenancePage from "@/app/(status-page)/[domain]/[locale]/(public)/events/(view)/maintenance/[id]/page";
import ReportPage from "@/app/(status-page)/[domain]/[locale]/(public)/events/(view)/report/[id]/page";
import ManagePage from "@/app/(status-page)/[domain]/[locale]/(public)/manage/[token]/page";
import UnsubscribePage from "@/app/(status-page)/[domain]/[locale]/(public)/unsubscribe/[token]/page";
import { AddressScreen } from "@/components/content/board/address-screen";
import {
  AddressLoadError,
  SoloLoadError,
} from "@/components/content/board/load-error";
import { StatusPageProvider } from "@/components/status-page/floating-button";
import { TRPCProvider } from "@/lib/trpc/client";

import { navigationState } from "./next-navigation.mock";

const slug = "acme";
const token = "0b8f3c1e-6f0e-4a53-9d3e-2f3f0d9b7a11";

const COULD_NOT_LOAD = "The status could not be loaded right now";
const DEAD_LINK = "This link no longer works";
const LOADING = "Loading…";
const HOME_TEXTS = [
  "Status now",
  "The services show here once the page loads again.",
];

const failed = () => TRPCClientError.from(new Error("Failed to fetch"));
const invalidAddress = () =>
  TRPCClientError.from({
    error: {
      code: -32600,
      message: "Invalid input",
      data: { code: "BAD_REQUEST", httpStatus: 400, zodError: { errors: [] } },
    },
  });
const notFoundRefusal = () =>
  TRPCClientError.from({
    error: {
      code: -32004,
      message: "Subscription not found",
      data: { code: "NOT_FOUND", httpStatus: 404, refusal: "not-found" },
    },
  });

function setup() {
  // a failed query stays failed for the render, as after its last retry
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, retryOnMount: false } },
  });
  const trpc = createTRPCOptionsProxy<StatusPageAppRouter>({
    client: createTRPCClient<StatusPageAppRouter>({ links: [] }),
    queryClient,
  });
  const trpcClient = createTRPCClient<StatusPageAppRouter>({ links: [] });
  return {
    queryClient,
    trpc,
    render: (node: React.ReactNode) =>
      renderToStaticMarkup(
        <NuqsTestingAdapter>
          <QueryClientProvider client={queryClient}>
            <TRPCProvider trpcClient={trpcClient} queryClient={queryClient}>
              <StatusPageProvider>{node}</StatusPageProvider>
            </TRPCProvider>
          </QueryClientProvider>
        </NuqsTestingAdapter>,
      ),
  };
}

type Setup = ReturnType<typeof setup>;

/** How a read ended: its data, or the error it failed with. */
type Read = { data: null } | { error: Error } | "pending";

async function seed(
  queryClient: QueryClient,
  queryKey: readonly unknown[],
  read: Read,
) {
  if (read === "pending") return;
  await queryClient.prefetchQuery({
    queryKey,
    queryFn: () =>
      "error" in read ? Promise.reject(read.error) : Promise.resolve(read.data),
  });
}

const tokenPages = {
  manage: async ({ queryClient, trpc, render }: Setup, read: Read) => {
    await seed(
      queryClient,
      trpc.statusPage.getSubscriptionByToken.queryKey({ slug, token }),
      read,
    );
    return render(<ManagePage />);
  },
  unsubscribe: async ({ queryClient, trpc, render }: Setup, read: Read) => {
    await seed(
      queryClient,
      trpc.statusPage.getSubscriberByToken.queryKey({ domain: slug, token }),
      read,
    );
    return render(<UnsubscribePage />);
  },
};

describe.each(Object.entries(tokenPages))("the %s page", (_, page) => {
  beforeEach(() => {
    navigationState.params = { domain: slug, token };
  });

  test("offers to try again when the read fails", async () => {
    const html = await page(setup(), { error: failed() });
    expect(html).toContain(COULD_NOT_LOAD);
    expect(html).toContain("Try again");
    expect(html).not.toContain(DEAD_LINK);
    for (const text of HOME_TEXTS) expect(html).not.toContain(text);
  });

  test.each<[string, Read]>([
    ["nothing", { data: null }],
    ["not-found", { error: notFoundRefusal() }],
    ["the address is not one", { error: invalidAddress() }],
  ])("calls the link dead when the server says %s", async (_, read) => {
    const html = await page(setup(), read);
    expect(html).toContain(DEAD_LINK);
    expect(html).not.toContain(COULD_NOT_LOAD);
  });

  test("says it is loading while the read is under way", async () => {
    expect(await page(setup(), "pending")).toContain(LOADING);
  });
});

const eventPages = {
  report: async ({ queryClient, trpc, render }: Setup, read: Read) => {
    await seed(
      queryClient,
      trpc.statusPage.getReport.queryKey({ id: 1, slug }),
      read,
    );
    return render(<ReportPage />);
  },
  maintenance: async ({ queryClient, trpc, render }: Setup, read: Read) => {
    await seed(
      queryClient,
      trpc.statusPage.getMaintenance.queryKey({ id: 1, slug }),
      read,
    );
    return render(<MaintenancePage />);
  },
};

describe.each(Object.entries(eventPages))("the %s page", (_, page) => {
  beforeEach(() => {
    navigationState.params = { domain: slug, id: "1" };
  });

  test("offers to try again when the read fails", async () => {
    const html = await page(setup(), { error: failed() });
    expect(html).toContain(COULD_NOT_LOAD);
    expect(html).toContain("Try again");
    for (const text of HOME_TEXTS) expect(html).not.toContain(text);
  });

  test("answers 404 only when there is no such event", async () => {
    await expect(page(setup(), { data: null })).rejects.toThrow(
      "NEXT_NOT_FOUND",
    );
  });

  test("is never empty while the read is under way", async () => {
    expect(await page(setup(), "pending")).toContain(LOADING);
  });
});

describe("a screen no page is left behind", () => {
  test("names itself in the browser's tab", () => {
    expect(
      renderToStaticMarkup(<AddressLoadError onRetry={() => {}} />),
    ).toContain(`<title>${COULD_NOT_LOAD}</title>`);
  });

  test("shows its message from the first render when its route brings the words", () => {
    navigationState.params = { locale: "pt" };
    const html = setup().render(
      <AddressScreen initial={{ locale: "pt", messages: {} }}>
        <SoloLoadError onRetry={() => {}} />
      </AddressScreen>,
    );
    expect(html).toContain(COULD_NOT_LOAD);
    expect(html).toContain('lang="pt"');
  });
});
