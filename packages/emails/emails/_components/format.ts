import type { EmailLanguage } from "./language";

const timeOptions = {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "UTC",
} satisfies Intl.DateTimeFormatOptions;

// en-US for "Sep" — en-GB abbreviates September as "Sept".
const time = new Intl.DateTimeFormat("en-US", timeOptions);
const timeByLanguage = {
  en: time,
  "pt-BR": new Intl.DateTimeFormat("pt-BR", timeOptions),
} satisfies Record<EmailLanguage, Intl.DateTimeFormat>;

/** "18 Sep", or "18 de set." in Portuguese. */
function dayMonth(day: string, month: string, language: EmailLanguage) {
  return language === "pt-BR" ? `${day} de ${month}` : `${day} ${month}`;
}

const longDay = new Intl.DateTimeFormat("en-US", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

const day = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

function parts(format: Intl.DateTimeFormat, date: Date) {
  const map = new Map(format.formatToParts(date).map((p) => [p.type, p.value]));
  return (type: Intl.DateTimeFormatPartTypes) => map.get(type) ?? "";
}

/** "18 Sep, 12:37 UTC" — no per-user timezone exists, so always UTC. */
export function formatDateTime(
  input: Date | string | number,
  language: EmailLanguage = "en",
): string {
  const date = new Date(input);
  if (Number.isNaN(date.getTime())) return String(input);
  const p = parts(timeByLanguage[language], date);
  return `${dayMonth(p("day"), p("month"), language)}, ${p("hour")}:${p("minute")} UTC`;
}

/** "12 Oct, 22:00 - 13 Oct, 01:00 UTC"; same-day windows show time only. */
export function formatDateTimeRange(
  from: Date | string | number,
  to: Date | string | number,
  language: EmailLanguage = "en",
): string {
  const start = new Date(from);
  const end = new Date(to);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return `${String(from)} - ${String(to)}`;
  }
  const s = parts(timeByLanguage[language], start);
  const e = parts(timeByLanguage[language], end);
  const sameDay =
    start.getUTCFullYear() === end.getUTCFullYear() &&
    s("day") === e("day") &&
    s("month") === e("month");
  const startLabel = `${dayMonth(s("day"), s("month"), language)}, ${s("hour")}:${s("minute")}`;
  const endLabel = sameDay
    ? `${e("hour")}:${e("minute")}`
    : `${dayMonth(e("day"), e("month"), language)}, ${e("hour")}:${e("minute")}`;
  return `${startLabel} - ${endLabel} UTC`;
}

/** "Fri 25 Sep 2026" — day-only dates carry no timezone suffix. */
export function formatDay(input: Date | string | number): string {
  const date = new Date(input);
  if (Number.isNaN(date.getTime())) return String(input);
  const p = parts(day, date);
  return `${p("weekday")} ${p("day")} ${p("month")} ${p("year")}`;
}

/** "Friday 25 September" — for titles. */
export function formatLongDay(input: Date | string | number): string {
  const date = new Date(input);
  if (Number.isNaN(date.getTime())) return String(input);
  const p = parts(longDay, date);
  return `${p("weekday")} ${p("day")} ${p("month")}`;
}

/** "25 Sep" — for subjects. */
export function formatShortDay(input: Date | string | number): string {
  const date = new Date(input);
  if (Number.isNaN(date.getTime())) return String(input);
  const p = parts(time, date);
  return `${p("day")} ${p("month")}`;
}

/** "2h 14m" between two instants; minutes only under an hour. */
export function formatElapsed(
  from: Date | string,
  to: Date | string,
  language: EmailLanguage = "en",
): string {
  const minutes = Math.max(
    0,
    Math.floor((new Date(to).getTime() - new Date(from).getTime()) / 60_000),
  );
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const unit = language === "pt-BR" ? "min" : "m";
  if (h === 0) return `${m}${unit}`;
  if (h < 24) return `${h}h ${m}${unit}`;
  return `${Math.floor(h / 24)}d ${h % 24}h`;
}

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const underAnHour = {
  en: "less than an hour",
  "pt-BR": "menos de 1 hora",
} satisfies Record<EmailLanguage, string>;

/**
 * "3 days", "1 hour": how long a link works, in whole days, or whole hours
 * under a day, and never more than what is left.
 */
export function formatLinkTerm(ms: number, language: EmailLanguage): string {
  if (ms < HOUR_MS) return underAnHour[language];
  const [unit, size] =
    ms < DAY_MS ? (["hour", HOUR_MS] as const) : (["day", DAY_MS] as const);
  return new Intl.NumberFormat(language, {
    style: "unit",
    unit,
    unitDisplay: "long",
  }).format(Math.floor(ms / size));
}

export function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}
