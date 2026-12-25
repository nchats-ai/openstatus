import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { FormSubscribeEmail } from "@/components/forms/form-subscribe-email";

import { openingFocus } from "./status-updates";

/** A dialog that holds only the elements named. */
const dialog = (...selectors: string[]) => ({
  querySelector: (selector: string) =>
    selectors.includes(selector) ? selector : null,
});

const FIELD = 'input[type="email"]';

describe("the subscribe dialog's focus", () => {
  it("opens on the e-mail field", () => {
    expect(openingFocus(dialog(FIELD, "h2"), false)).toBe(FIELD);
  });

  it("opens on the title on a touch screen", () => {
    expect(openingFocus(dialog(FIELD, "h2"), true)).toBe("h2");
  });

  it("chooses nothing on a tab without the field", () => {
    expect(openingFocus(dialog("h2"), false)).toBeNull();
    expect(openingFocus(dialog("h2"), true)).toBeNull();
  });
});

describe("the address typed before the dialog was closed", () => {
  it("is in the field when the form comes back", () => {
    const html = renderToStaticMarkup(
      <FormSubscribeEmail
        defaultEmail="ana@example.com"
        onSubmit={async () => {}}
      />,
    );
    expect(html).toMatch(
      /<input [^>]*type="email"[^>]*value="ana@example.com"/,
    );
  });
});
