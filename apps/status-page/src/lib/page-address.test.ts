import { describe, expect, test } from "vitest";

import { localeHome, mountPathOf, splitPageAddress } from "./page-address";

describe("splitPageAddress", () => {
  test("splits a host and a locale path", () => {
    expect(splitPageAddress("status.acme.com/en")).toEqual({
      host: "status.acme.com",
      path: "en",
    });
    expect(splitPageAddress("Status.Acme.com/PT")).toEqual({
      host: "status.acme.com",
      path: "pt",
    });
  });

  test.each([
    "status.acme.com",
    "status.acme.com/",
    "status.acme.com/en/",
    "status.acme.com/en/events",
    "status.acme.com/docs",
    // `es` is not a locale of the app yet
    "status.acme.com/es",
    // a slug must not take a path
    "acme/en",
    "",
  ])("%j has no path", (address) => {
    expect(splitPageAddress(address).path).toBeNull();
    expect(mountPathOf(address)).toBe("");
  });

  test("no address", () => {
    expect(splitPageAddress(null)).toEqual({ host: "", path: null });
    expect(splitPageAddress(undefined)).toEqual({ host: "", path: null });
  });

  test("mountPathOf", () => {
    expect(mountPathOf("status.acme.com/en")).toBe("/en");
  });
});

describe("localeHome", () => {
  test("keeps a leading locale segment", () => {
    expect(localeHome("/en/events/report/1")).toBe("/en");
    expect(localeHome("/pt")).toBe("/pt");
  });

  test("is the root otherwise", () => {
    expect(localeHome("/")).toBe("/");
    expect(localeHome("/acme/en")).toBe("/");
    expect(localeHome("/events")).toBe("/");
  });
});
