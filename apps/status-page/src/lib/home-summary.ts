/**
 * The home's answer: from the components' states, the open incidents and the
 * maintenances ahead, the tone, the headline and the sentence of the drawing.
 * The words come in through `HomeSummaryWords`, so this stays pure.
 */
import { TZDate } from "@date-fns/tz";
import type { StatusReportImpact } from "@openstatus/ui/components/blocks/status.types";

import {
  capitalize,
  mediumDate,
  shortDate,
  weekday,
  withHourArticles,
} from "./event-time";
import { formatClock } from "./formatter";

export type ComponentState = StatusReportImpact | "maintenance";

export type Tone = "ok" | "warn" | "bad" | "info" | "none";

export interface HomeSummaryInput {
  components: { name: string; state: ComponentState }[];
  openIncidents: number;
  /** Those not finished yet, running and ahead, with their services' names. */
  maintenances: { from: Date; to: Date; services: string[] }[];
  /** Set while some day of the calendar has no data. */
  since?: Date;
  now: Date;
  timeZone: string;
  locale: string;
}

export interface HomeSummary {
  tone: Tone;
  icon: "check_circle" | "warning" | "cancel" | "construction" | "info";
  title: string;
  text: string;
}

export interface HomeSummaryWords {
  /** One to ten, as said before "services". */
  numbers: string[];
  /** One to ten, as said before "maintenances" at the start of a sentence. */
  maintenanceNumbers: string[];
  allWorking: string;
  noIncident: string;
  maintenanceInProgress: string;
  nonePublished: string;
  andMaintenance: (problem: string) => string;
  unstableTitle: (count: number, number: string) => string;
  downTitle: (count: number, number: string) => string;
  openIncidentTitle: (count: number, number: string) => string;
  down: (count: number, names: string) => string;
  degraded: (count: number, names: string) => string;
  partial: (count: number, names: string) => string;
  maintenance: (count: number, names: string) => string;
  maintenanceRunning: string;
  until: (clause: string, time: string) => string;
  untilDate: (clause: string, date: string, time: string) => string;
  sentence: (clause: string) => string;
  otherServices: (count: number, number: string) => string;
  allServices: (count: number, number: string) => string;
  onePlanned: (day: string) => string;
  manyPlanned: (number: string) => string;
  today: string;
  publishedSince: (date: string) => string;
}

export function sinceDate(date: Date, locale: string, timeZone: string) {
  if (locale !== "pt") return mediumDate(date, locale, timeZone);
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

/** A date's day in the zone, as that date's UTC midnight. */
export function calendarDay(date: Date, timeZone: string) {
  const zoned = new TZDate(date, timeZone);
  return Date.UTC(zoned.getFullYear(), zoned.getMonth(), zoned.getDate());
}

const DAY_MS = 86_400_000;

function daysBetween(from: Date, to: Date, timeZone: string) {
  return (calendarDay(to, timeZone) - calendarDay(from, timeZone)) / DAY_MS;
}

/** "today", a weekday within the week, else the date. */
function plannedDay(
  start: Date,
  { now, timeZone, locale }: HomeSummaryInput,
  words: HomeSummaryWords,
) {
  const days = daysBetween(now, start, timeZone);
  if (days === 0) return words.today;
  if (days < 7) return weekday(start, locale, timeZone);
  return shortDate(start, locale, timeZone);
}

function spell(count: number, numbers: string[]) {
  return numbers[count - 1] ?? String(count);
}

export function homeSummary(
  input: HomeSummaryInput,
  words: HomeSummaryWords,
): HomeSummary {
  const { components, openIncidents, maintenances, now, locale } = input;
  const names = (state: ComponentState) =>
    components.filter((c) => c.state === state).map((c) => c.name);
  const down = names("major_outage");
  const degraded = names("degraded_performance");
  const partial = names("partial_outage");
  const inMaintenance = names("maintenance");
  const running = maintenances.filter((m) => m.from <= now && m.to > now);

  const list = (items: string[]) =>
    new Intl.ListFormat(locale, { type: "conjunction" }).format(items);
  const number = (count: number) => spell(count, words.numbers);
  const title = (text: (count: number, number: string) => string, n: number) =>
    capitalize(text(n, number(n)), locale);

  const unstable = degraded.length + partial.length;
  const affected = down.length + unstable + inMaintenance.length;
  const others = components.length - affected;

  const timed = (clause: string, ends: number) => {
    const end = new Date(ends);
    const time = formatClock(end, locale, input.timeZone);
    return daysBetween(now, end, input.timeZone) === 0
      ? withHourArticles(words.until(clause, time), locale)
      : words.untilDate(clause, shortDate(end, locale, input.timeZone), time);
  };

  const maintenanceSentence = () => {
    if (inMaintenance.length === 0) {
      if (running.length === 0) return undefined;
      const last = Math.max(...running.map((m) => m.to.getTime()));
      return words.sentence(timed(words.maintenanceRunning, last));
    }

    // one sentence for the services of each end time
    const ends = new Map<number | undefined, string[]>();
    for (const name of inMaintenance) {
      const own = running.filter((m) => m.services.includes(name));
      const end =
        own.length > 0
          ? Math.max(...own.map((m) => m.to.getTime()))
          : undefined;
      ends.set(end, [...(ends.get(end) ?? []), name]);
    }
    return [...ends]
      .sort(([a = 0], [b = 0]) => a - b)
      .map(([end, services]) => {
        const clause = words.maintenance(services.length, list(services));
        return words.sentence(end === undefined ? clause : timed(clause, end));
      })
      .join(" ");
  };

  const maintenance = maintenanceSentence();
  const clauses = [
    down.length > 0 ? words.down(down.length, list(down)) : undefined,
    degraded.length > 0
      ? words.degraded(degraded.length, list(degraded))
      : undefined,
    partial.length > 0
      ? words.partial(partial.length, list(partial))
      : undefined,
  ].filter((clause) => clause !== undefined);

  if (clauses.length > 0) {
    const problem =
      down.length > 0
        ? title(words.downTitle, down.length)
        : title(words.unstableTitle, unstable);
    // with a maintenance beside the problem, the others go unsaid
    const rest =
      maintenance ??
      (others > 0 ? words.otherServices(others, number(others)) : undefined);
    // English gives each state a sentence of its own, in the colon form
    const problems =
      locale === "en"
        ? clauses.map(words.sentence).join(" ")
        : words.sentence(list(clauses));
    return {
      tone: down.length > 0 ? "bad" : "warn",
      icon: down.length > 0 ? "cancel" : "warning",
      title: maintenance ? words.andMaintenance(problem) : problem,
      text: [problems, rest].filter(Boolean).join(" "),
    };
  }

  if (maintenance) {
    return {
      tone: "info",
      icon: "construction",
      title: words.maintenanceInProgress,
      text: [
        maintenance,
        affected > 0 && others > 0
          ? words.otherServices(others, number(others))
          : undefined,
      ]
        .filter(Boolean)
        .join(" "),
    };
  }

  // an incident that names no service
  if (openIncidents > 0) {
    return {
      tone: "info",
      icon: "info",
      title: title(words.openIncidentTitle, openIncidents),
      text:
        components.length > 0
          ? words.allServices(components.length, number(components.length))
          : "",
    };
  }

  const ahead = maintenances
    .filter((m) => m.from > now)
    .sort((a, b) => a.from.getTime() - b.from.getTime());
  const tail = () => {
    if (ahead.length === 1) {
      return words.onePlanned(plannedDay(ahead[0].from, input, words));
    }
    if (ahead.length > 1) {
      return words.manyPlanned(spell(ahead.length, words.maintenanceNumbers));
    }
    return input.since
      ? words.publishedSince(sinceDate(input.since, locale, input.timeZone))
      : undefined;
  };

  // with no service listed there is none to say is working
  const empty = components.length === 0;
  return {
    tone: "ok",
    icon: "check_circle",
    title: empty ? words.nonePublished : words.allWorking,
    text: [empty ? undefined : words.noIncident, tail()]
      .filter(Boolean)
      .join(" "),
  };
}
