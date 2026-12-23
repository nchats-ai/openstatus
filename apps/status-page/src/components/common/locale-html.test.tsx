import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";

import { navigationState } from "@/test/next-navigation.mock";

import { LocaleHtml } from "./locale-html";

test.each([
  [{ domain: "acme", locale: "pt" }, "pt"],
  // no page, or a segment that is no language of the app
  [{}, "en"],
  [{ domain: "acme", locale: "xx" }, "en"],
])("%o → lang %s", (params: Record<string, string>, lang) => {
  navigationState.params = params;
  expect(renderToStaticMarkup(<LocaleHtml />)).toContain(
    `<html lang="${lang}">`,
  );
});
