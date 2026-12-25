/** @jsxRuntime automatic @jsxImportSource react */

import "./test-preload.ts";
import { render } from "react-email";
import { describe, expect, test } from "vitest";

import { pageSubscriptionSubject } from "../emails/_components/copy";
import {
  formatDateTime,
  formatDateTimeRange,
  formatElapsed,
} from "../emails/_components/format";
import { emailLanguage } from "../emails/_components/language";
import PageSubscriptionEmail from "../emails/page-subscription";
import PageUpdateEmail, { pageUpdatePreheader } from "../emails/page-update";
import { pageUpdateSubject } from "./client";

const text = async (element: React.JSX.Element) =>
  render(element, { plainText: true });

const update = {
  pageTitle: "Acme",
  reportTitle: "API fora do ar",
  status: "monitoring" as const,
  date: "2026-09-18T12:37:00Z",
  reportStartedAt: "2026-09-18T10:23:00Z",
  updateIndex: 3,
  message: "Acompanhando.",
  pageComponents: ["API"],
  componentImpacts: [{ name: "API", impact: "partial_outage" as const }],
  statusPageUrl: "https://status.example.com",
  unsubscribeUrl: "https://status.example.com/unsubscribe/t",
  manageUrl: "https://status.example.com/manage/t",
};

describe("emails of a Portuguese page", () => {
  test("only the pt page language selects Portuguese", () => {
    expect(emailLanguage("pt")).toBe("pt-BR");
    expect(emailLanguage("fr")).toBe("en");
    expect(emailLanguage(undefined)).toBe("en");
  });

  test("confirm subscription", async () => {
    const body = await text(
      <PageSubscriptionEmail
        page="Acme"
        link="https://status.example.com/verify/t"
        locale="pt"
      />,
    );
    // the plain-text rendering writes headings in capitals
    expect(body).toContain("CONFIRME SUA INSCRIÇÃO EM ACME");
    expect(body).toContain("Confirmar inscrição");
    expect(body).toContain("Suporte");
    expect(body.toLowerCase()).not.toContain("confirm your subscription");
    expect(pageSubscriptionSubject("Acme", "pt-BR")).toBe(
      "Confirme sua inscrição em Acme",
    );
  });

  test.each([
    [
      "en",
      "Once confirmed, you get email updates about: Web app, API. The link is valid for 7 days.",
    ],
    [
      "pt",
      "Depois de confirmar, você recebe por e-mail as atualizações de: Web app, API. O link vale por 7 dias.",
    ],
  ])("confirm subscription to some services, %s", async (locale, sentence) => {
    const body = await text(
      <PageSubscriptionEmail
        page="Acme"
        link="https://status.example.com/verify/t"
        locale={locale}
        components={["Web app", "API"]}
      />,
    );
    expect(body.replace(/\s+/g, " ")).toContain(sentence);
  });

  test("a service's name is text, not markup", async () => {
    const html = await render(
      <PageSubscriptionEmail
        page="Acme"
        link="https://status.example.com/verify/t"
        components={['<a href="https://evil.example">API</a>']}
      />,
    );
    expect(html).not.toContain('<a href="https://evil.example">');
    expect(html).toContain("&lt;a href=");
  });

  test("incident update, with its footer", async () => {
    const body = await text(<PageUpdateEmail {...update} locale="pt" />);
    for (const expected of [
      "Atualização 3",
      "18 de set., 12:37 UTC",
      "2h 14min desde o início",
      "Interrupção parcial",
      "Acompanhar na página de status",
      "Cancelar inscrição",
      "Gerenciar avisos",
      "porque se inscreveu nas atualizações de Acme",
    ]) {
      expect(body).toContain(expected);
    }
    expect(body).not.toContain("Unsubscribe");
    expect(pageUpdatePreheader({ ...update, locale: "pt" })).toBe(
      "Monitorando: API.",
    );
    expect(
      pageUpdatePreheader({
        ...update,
        status: "investigating",
        pageComponents: ["API", "Site"],
        locale: "pt",
      }),
    ).toBe("Impacto em: API, Site.");
  });

  test("maintenance", async () => {
    const body = await text(
      <PageUpdateEmail
        {...update}
        status="maintenance"
        startsAt="2026-10-12T22:00:00Z"
        endsAt="2026-10-13T01:00:00Z"
        locale="pt"
      />,
    );
    expect(body).toContain("12 de out., 22:00 - 13 de out., 01:00 UTC");
    expect(
      pageUpdateSubject({
        status: "maintenance",
        reportTitle: "Banco",
        locale: "pt",
      }),
    ).toBe("Manutenção: Banco");
    expect(
      pageUpdateSubject({
        status: "resolved",
        reportTitle: "API",
        locale: "pt",
      }),
    ).toBe("RESOLVIDO: API");
  });

  test("English is what it was without a page language", () => {
    expect(pageUpdateSubject({ status: "resolved", reportTitle: "API" })).toBe(
      "RESOLVED: API",
    );
    expect(formatDateTime("2026-09-18T12:37:00Z")).toBe("18 Sep, 12:37 UTC");
    expect(
      formatDateTimeRange("2026-10-12T22:00:00Z", "2026-10-12T23:00:00Z"),
    ).toBe("12 Oct, 22:00 - 23:00 UTC");
    expect(formatElapsed("2026-09-18T10:23:00Z", "2026-09-18T12:37:00Z")).toBe(
      "2h 14m",
    );
  });
});
