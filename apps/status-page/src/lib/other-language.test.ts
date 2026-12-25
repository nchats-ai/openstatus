import { describe, expect, test } from "vitest";

import { otherLanguageHistory, otherLanguagePage } from "./other-language";

const languages = {
  pt: "https://status.acme.com",
  en: "https://status.acme.com/en",
  "x-default": "https://status.acme.com",
};

describe("otherLanguagePage", () => {
  test("is the host's page in the other language", () => {
    expect(otherLanguagePage(languages, "pt")).toEqual({
      locale: "en",
      url: "https://status.acme.com/en",
    });
    expect(otherLanguagePage(languages, "en")).toEqual({
      locale: "pt",
      url: "https://status.acme.com",
    });
  });

  test("is nothing for a page without a translation", () => {
    expect(otherLanguagePage(undefined, "pt")).toBeUndefined();
    expect(otherLanguagePage({ pt: languages.pt }, "pt")).toBeUndefined();
  });
});

describe("otherLanguageHistory", () => {
  test("stays on the maintenances", () => {
    expect(otherLanguageHistory(languages.en, "maintenances")).toBe(
      "https://status.acme.com/en/events?tab=maintenances",
    );
  });

  test("names no tab for the incidents", () => {
    expect(otherLanguageHistory(languages.en, "reports")).toBe(
      "https://status.acme.com/en/events",
    );
  });
});
