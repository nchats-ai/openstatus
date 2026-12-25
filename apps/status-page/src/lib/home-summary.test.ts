import { afterEach, describe, expect, test } from "vitest";

import { useHomeSummaryWords } from "@/components/content/board/use-home-summary-words";
import { intlState } from "@/test/next-intl.mock";

import pt from "../../messages/pt.json";
import {
  type ComponentState,
  type HomeSummaryInput,
  homeSummary,
} from "./home-summary";

const NAMES = [
  "Painel web",
  "API",
  "Chat web",
  "WhatsApp",
  "Respostas da IA",
  "Uploads e arquivos",
];

const now = new Date("2026-11-11T13:30:00Z"); // a Wednesday, 10:30 in São Paulo

function summary(
  states: Record<string, ComponentState>,
  rest: Partial<HomeSummaryInput> = {},
  locale = "pt",
) {
  intlState.locale = locale;
  intlState.catalog = locale === "pt" ? pt : undefined;
  return homeSummary(
    {
      components: NAMES.map((name) => ({
        name,
        state: states[name] ?? "operational",
      })),
      openIncidents: 0,
      maintenances: [],
      now,
      timeZone: "America/Sao_Paulo",
      locale,
      ...rest,
    },
    // a plain function under the test double of `useExtracted`
    useHomeSummaryWords(),
  );
}

afterEach(() => {
  intlState.locale = "en";
  intlState.catalog = undefined;
});

const running = {
  from: new Date("2026-11-11T12:00:00Z"),
  to: new Date("2026-11-11T16:00:00Z"),
  services: ["Painel web", "API"],
};
const planned = (day: string) => ({
  from: new Date(`${day}T05:00:00Z`),
  to: new Date(`${day}T06:00:00Z`),
  services: ["API"],
});

describe("homeSummary", () => {
  test("all fine", () => {
    expect(summary({})).toEqual({
      tone: "ok",
      icon: "check_circle",
      title: "Todos os serviços estão funcionando",
      text: "Nenhum incidente em aberto.",
    });
  });

  test("one unstable", () => {
    expect(summary({ WhatsApp: "degraded_performance" })).toMatchObject({
      tone: "warn",
      title: "Um serviço com instabilidade",
      text: "WhatsApp está degradado. Os outros cinco serviços estão funcionando.",
    });
  });

  test("two unstable", () => {
    expect(
      summary({
        WhatsApp: "degraded_performance",
        "Uploads e arquivos": "degraded_performance",
      }),
    ).toMatchObject({
      title: "Dois serviços com instabilidade",
      text: "WhatsApp e Uploads e arquivos estão degradados. Os outros quatro serviços estão funcionando.",
    });
  });

  test("down and partial", () => {
    expect(
      summary({
        WhatsApp: "major_outage",
        "Respostas da IA": "partial_outage",
      }),
    ).toMatchObject({
      tone: "bad",
      icon: "cancel",
      title: "Um serviço fora do ar",
      text: "WhatsApp está fora do ar e Respostas da IA funciona em parte. Os outros quatro serviços estão funcionando.",
    });
  });

  test("an incident that names no service", () => {
    expect(summary({}, { openIncidents: 1 })).toEqual({
      tone: "info",
      icon: "info",
      title: "Há um incidente em aberto",
      text: "Os seis serviços estão funcionando.",
    });
  });

  test("maintenance now", () => {
    expect(
      summary(
        { "Painel web": "maintenance", API: "maintenance" },
        { maintenances: [running] },
      ),
    ).toMatchObject({
      tone: "info",
      icon: "construction",
      title: "Manutenção em andamento",
      text: "Painel web e API estão em manutenção até as 13:00. Os outros quatro serviços estão funcionando.",
    });
  });

  test("a maintenance ending at one takes the singular article", () => {
    const night = {
      from: new Date("2026-11-11T12:00:00Z"),
      to: new Date("2026-11-12T04:00:00Z"),
      services: ["API"],
    };
    expect(
      summary(
        { API: "maintenance" },
        { maintenances: [night], now: new Date("2026-11-12T03:10:00Z") },
      ).text,
    ).toContain("até a 01:00.");
  });

  test("a problem and a maintenance", () => {
    expect(
      summary(
        {
          "Uploads e arquivos": "degraded_performance",
          "Painel web": "maintenance",
          API: "maintenance",
        },
        { maintenances: [running] },
      ),
    ).toMatchObject({
      tone: "warn",
      title: "Um serviço com instabilidade e uma manutenção em andamento",
      text: "Uploads e arquivos está degradado. Painel web e API estão em manutenção até as 13:00.",
    });
  });

  test("each running maintenance says its own end", () => {
    const later = {
      ...running,
      to: new Date("2026-11-11T18:00:00Z"),
      services: ["Chat web"],
    };
    expect(
      summary(
        {
          "Painel web": "maintenance",
          API: "maintenance",
          "Chat web": "maintenance",
        },
        { maintenances: [later, running] },
      ).text,
    ).toBe(
      "Painel web e API estão em manutenção até as 13:00. Chat web está em manutenção até as 15:00. Os outros três serviços estão funcionando.",
    );
  });

  test("English says each state in the colon form", () => {
    expect(
      summary(
        {
          WhatsApp: "major_outage",
          "Respostas da IA": "partial_outage",
        },
        {},
        "en",
      ).text,
    ).toBe(
      "WhatsApp: down. Respostas da IA: working in part. The other four services are working.",
    );
    expect(
      summary(
        {
          WhatsApp: "degraded_performance",
          "Uploads e arquivos": "degraded_performance",
        },
        {},
        "en",
      ).text,
    ).toContain("WhatsApp and Uploads e arquivos: degraded.");
    expect(
      summary(
        { "Painel web": "maintenance", API: "maintenance" },
        { maintenances: [running] },
        "en",
      ).text,
    ).toContain("Painel web and API: under maintenance until 13:00.");
  });

  test("a page with no service says nothing of them", () => {
    expect(summary({}, { components: [] }, "en")).toMatchObject({
      title: "No published incident",
      text: "",
    });
    expect(summary({}, { components: [], openIncidents: 1 }, "en").text).toBe(
      "",
    );
  });

  test("maintenances ahead", () => {
    expect(summary({}, { maintenances: [planned("2026-11-14")] }).text).toBe(
      "Nenhum incidente em aberto. Há uma manutenção programada para sábado.",
    );
    expect(
      summary({}, { maintenances: [planned("2026-12-02")] }, "en").text,
    ).toBe("No open incident. A maintenance is planned for Dec 2.");
    expect(
      summary(
        {},
        { maintenances: [planned("2026-11-14"), planned("2026-11-17")] },
      ).text,
    ).toBe("Nenhum incidente em aberto. Há duas manutenções programadas.");
  });

  test("some day has no data", () => {
    const since = new Date("2026-12-24T12:00:00Z");
    expect(summary({}, { since }).text).toBe(
      "Nenhum incidente em aberto. Esta página publica incidentes desde 24/12/2026.",
    );
    expect(summary({}, { since }, "en").text).toBe(
      "No open incident. This page has published incidents since Dec 24, 2026.",
    );
  });

  test("counts beyond the spelled ones are written in digits", () => {
    const components = Array.from({ length: 12 }, (_, i) => ({
      name: `S${i + 1}`,
      state: "major_outage" as const,
    }));
    expect(summary({}, { components }, "en")).toMatchObject({
      title: "12 services are down",
    });
  });
});
