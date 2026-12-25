import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { unbroken } from "./unbroken";

const render = (text: string) => renderToStaticMarkup(<p>{unbroken(text)}</p>);
const kept = (word: string) => `<span class="sp-nb">${word}</span>`;

describe("unbroken", () => {
  it("keeps each e-mail in one piece", () => {
    expect(render("Your e-mail. Two E-Mails")).toBe(
      `<p>Your ${kept("e-mail")}. Two ${kept("E-Mails")}</p>`,
    );
  });

  it("leaves a text without one, and an address, as they are", () => {
    expect(render("Sent to a***@e-mail.com")).toBe(
      "<p>Sent to a***@e-mail.com</p>",
    );
  });
});
