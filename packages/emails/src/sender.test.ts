import { describe, expect, test } from "vitest";

import { statusPageFrom } from "./sender";

describe("statusPageFrom", () => {
  test("quotes the page title", () => {
    expect(statusPageFrom("Acme")).toBe('"Acme" <updates@example.com>');
  });

  test("keeps commas inside the quoted name", () => {
    expect(statusPageFrom("Acme, Inc.")).toBe(
      '"Acme, Inc." <updates@example.com>',
    );
  });

  test("strips characters that would break the header", () => {
    expect(statusPageFrom('Acme "EU" <status>\r\nBcc: x\\y')).toBe(
      '"Acme EU status Bcc: x y" <updates@example.com>',
    );
  });

  test("strips @ so the name can't pose as an address", () => {
    expect(statusPageFrom("security@paypal.com")).toBe(
      '"security paypal.com" <updates@example.com>',
    );
  });

  test("caps the length without splitting characters", () => {
    const from = statusPageFrom(`${"a".repeat(59)}🚀🚀`);
    expect(from).toBe(`"${"a".repeat(59)}🚀" <updates@example.com>`);
  });

  test("falls back to the footer name when nothing is left", () => {
    expect(statusPageFrom(' "<>" ')).toBe(
      '"Example Status" <updates@example.com>',
    );
    expect(statusPageFrom(null)).toBe('"Example Status" <updates@example.com>');
  });
});
