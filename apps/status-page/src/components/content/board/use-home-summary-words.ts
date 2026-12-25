"use client";

import { useExtracted } from "next-intl";

import type { HomeSummaryWords } from "@/lib/home-summary";

/** The words of `homeSummary`, in the page's language. */
export function useHomeSummaryWords(): HomeSummaryWords {
  const t = useExtracted();
  const plural = (count: number, one: string, other: string) =>
    count === 1 ? one : other;

  return {
    numbers: t("one,two,three,four,five,six,seven,eight,nine,ten").split(","),
    maintenanceNumbers: t(
      "One,Two,Three,Four,Five,Six,Seven,Eight,Nine,Ten",
    ).split(","),
    allWorking: t("All services are working"),
    noIncident: t("No open incident."),
    maintenanceInProgress: t("Maintenance in progress"),
    nonePublished: t("No published incident"),
    andMaintenance: (problem) =>
      t("{problem} and a maintenance is in progress", { problem }),
    unstableTitle: (count, number) =>
      plural(
        count,
        t("{number} service is unstable", { number }),
        t("{number} services are unstable", { number }),
      ),
    downTitle: (count, number) =>
      plural(
        count,
        t("{number} service is down", { number }),
        t("{number} services are down", { number }),
      ),
    openIncidentTitle: (count, number) =>
      plural(
        count,
        t("There is an open incident"),
        t("There are {number} open incidents", { number }),
      ),
    // `{name}` and `{names}` keep two messages where English says both alike
    down: (count, names) =>
      plural(
        count,
        t("{name}: down", { name: names }),
        t("{names}: down", { names }),
      ),
    degraded: (count, names) =>
      plural(
        count,
        t("{name}: degraded", { name: names }),
        t("{names}: degraded", { names }),
      ),
    partial: (count, names) =>
      plural(
        count,
        t("{name}: working in part", { name: names }),
        t("{names}: working in part", { names }),
      ),
    maintenance: (count, names) =>
      plural(
        count,
        t("{name}: under maintenance", { name: names }),
        t("{names}: under maintenance", { names }),
      ),
    maintenanceRunning: t("A maintenance is in progress"),
    until: (clause, time) => t("{clause} until {time}", { clause, time }),
    untilDate: (clause, date, time) =>
      t("{clause} until {date}, {time}", { clause, date, time }),
    sentence: (clause) => t("{clause}.", { clause }),
    otherServices: (count, number) =>
      plural(
        count,
        t("The other service is working."),
        t("The other {number} services are working.", { number }),
      ),
    allServices: (count, number) =>
      plural(
        count,
        t("The service is working."),
        t("The {number} services are working.", { number }),
      ),
    onePlanned: (day) => t("A maintenance is planned for {day}.", { day }),
    manyPlanned: (number) =>
      t("{number} maintenances are planned.", { number }),
    today: t("today"),
    publishedSince: (date) =>
      t("This page has published incidents since {date}.", { date }),
  };
}
