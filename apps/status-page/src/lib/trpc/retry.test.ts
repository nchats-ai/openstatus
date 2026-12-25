import { QueryClient } from "@tanstack/react-query";
import { TRPCClientError } from "@trpc/client";
import { describe, expect, test } from "vitest";

import { retryRead } from "./retry";

const answered = (httpStatus: number) =>
  TRPCClientError.from({
    error: { code: -32600, message: "refused", data: { httpStatus } },
  });

async function attempts(error: Error) {
  let count = 0;
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: retryRead, retryDelay: 0 } },
  });
  await queryClient.prefetchQuery({
    queryKey: ["read"],
    queryFn: () => {
      count += 1;
      return Promise.reject(error);
    },
  });
  return count;
}

describe("retryRead", () => {
  test.each([400, 404])("asks once when the answer is %i", async (status) => {
    expect(await attempts(answered(status))).toBe(1);
  });

  test.each<[string, Error]>([
    ["a server error", answered(500)],
    ["a network failure", TRPCClientError.from(new Error("Failed to fetch"))],
  ])("retries %s", async (_, error) => {
    expect(await attempts(error)).toBe(4);
  });
});
