/** @jsxRuntime automatic @jsxImportSource react */

// A page at `status.acme.com/en` shares its host with the page of
// `status.acme.com`: what its subscribers get has to lead back to it.
import "./test-preload.ts";
import type { ReactElement } from "react";
import { render } from "react-email";
import { describe, expect, test } from "vitest";

import PageSubscriptionEmail from "../emails/page-subscription";
import PageUpdateEmail from "../emails/page-update";
import StatusPageMagicLinkEmail from "../emails/status-page-magic-link";

const emails = {
  subscription: (home: string) => (
    <PageSubscriptionEmail page="Acme" link={`${home}/verify/s3cret`} />
  ),
  update: (home: string) => (
    <PageUpdateEmail
      pageTitle="Acme"
      reportTitle="Slow API"
      status="monitoring"
      date="2026-06-19T11:00:00Z"
      message="Looking into it"
      pageComponents={[]}
      statusPageUrl={home}
      manageUrl={`${home}/manage/s3cret`}
      unsubscribeUrl={`${home}/unsubscribe/s3cret`}
    />
  ),
  "magic link": (home: string) => (
    <StatusPageMagicLinkEmail page="Acme" link={`${home}/verify/s3cret`} />
  ),
};

/** The web links of an e-mail in order: the header's brand comes first. */
async function links(email: ReactElement) {
  const html = await render(email);
  return [...html.matchAll(/\shref="(https?:[^"]*)"/g)].map(([, url]) => url);
}

describe.each(Object.entries(emails))("%s e-mail", (_, email) => {
  test("of a page under a path, stays under it", async () => {
    const home = "https://status.acme.com/en";
    const [header, ...rest] = await links(email(home));
    expect(header).toBe(home);
    expect(rest.length).toBeGreaterThan(0);
    expect(rest.filter((url) => !url.startsWith(home))).toEqual([]);
  });

  test.each([
    ["https://status.acme.com", "https://status.acme.com"],
    ["https://acme.example.com", "https://acme.example.com"],
    ["https://status.acme.com/EN", "https://status.acme.com/EN"],
    // routed by path: the slug is not a path a page lives under
    ["https://www.example.com/acme", "https://www.example.com"],
  ])("of %s keeps the header at %s", async (home, expected) => {
    const [header] = await links(email(home));
    expect(header).toBe(expected);
  });
});
