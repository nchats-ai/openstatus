import { TRPCClientError } from "@trpc/client";
import { describe, expect, it } from "vitest";

import { isDeadLink, refusalOf } from "./refusal";

describe("refusalOf", () => {
  it("reads the refusal the server sent", () => {
    const error = TRPCClientError.from({
      error: {
        code: -32004,
        message: "Subscription not found",
        data: { code: "NOT_FOUND", httpStatus: 404, refusal: "not-found" },
      },
    });

    expect(refusalOf(error)).toBe("not-found");
  });

  it("finds none in any other failure", () => {
    expect(
      refusalOf(TRPCClientError.from(new Error("Failed to fetch"))),
    ).toBeNull();
    expect(refusalOf(new Error("not-found"))).toBeNull();
    expect(refusalOf(null)).toBeNull();
  });
});

describe("isDeadLink", () => {
  const validation = (httpStatus: number) =>
    TRPCClientError.from({
      error: {
        code: -32600,
        message: "Invalid input",
        data: { httpStatus, zodError: { errors: [] } },
      },
    });

  it("is dead for an address the server does not take", () => {
    expect(isDeadLink(validation(400))).toBe(true);
  });

  it("is not dead when the server itself failed to parse", () => {
    expect(isDeadLink(validation(500))).toBe(false);
  });
});
