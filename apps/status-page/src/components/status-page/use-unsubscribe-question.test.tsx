import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  useUnsubscribedNotice,
  useUnsubscribeQuestion,
} from "./use-unsubscribe-question";

function Question({ email }: { email?: string }) {
  const { title, text } = useUnsubscribeQuestion(email);
  return (
    <>
      <h1>{title}</h1>
      <p>{text}</p>
    </>
  );
}

describe("useUnsubscribeQuestion", () => {
  it("names the address, not the page", () => {
    const html = renderToStaticMarkup(<Question email="a***@acme.com" />);
    expect(html).toContain("<h1>Unsubscribe?</h1>");
    expect(html).toContain("notices at a***@acme.com.</p>");
  });

  it("ends the sentence early without an address", () => {
    expect(renderToStaticMarkup(<Question email="" />)).toContain(
      "notices.</p>",
    );
  });
});

function Notice({ email, invites }: { email?: string; invites: boolean }) {
  return <p>{useUnsubscribedNotice(email, invites)}</p>;
}

describe("useUnsubscribedNotice", () => {
  const notice = (email: string, invites: boolean) =>
    renderToStaticMarkup(<Notice email={email} invites={invites} />);
  const again = "You can subscribe again whenever you like.";

  it("names the address", () => {
    expect(notice("a***@acme.com", false)).toBe(
      "<p>We will send no more notices to a***@acme.com.</p>",
    );
    expect(notice("a***@acme.com", true)).toBe(
      `<p>We will send no more notices to a***@acme.com. ${again}</p>`,
    );
  });

  it("ends the sentence early without an address", () => {
    expect(notice("", false)).toBe("<p>We will send no more notices.</p>");
    expect(notice("", true)).toBe(
      `<p>We will send no more notices. ${again}</p>`,
    );
  });
});
