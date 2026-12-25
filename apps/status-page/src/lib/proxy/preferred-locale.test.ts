import { describe, expect, test } from "vitest";

import { preferredLocale } from "./preferred-locale";

describe("preferredLocale", () => {
  test.each([
    ["pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7", "pt"],
    ["en;q=0.5, de;q=0.8", "de"],
    ["es-ES,es;q=0.9,fr;q=0.4", "fr"],
    ["pt;q=0, en", "en"],
    ["es", "en"],
    ["*", "en"],
    ["", "en"],
    [null, "en"],
  ])("%s → %s", (header, locale) => {
    expect(preferredLocale(header)).toBe(locale);
  });
});
