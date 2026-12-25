/** The board's dates, in the page's zone. */
import { timeZoneShortName } from "@openstatus/utils";

function format(
  date: Date,
  locale: string,
  timeZone: string,
  options: Intl.DateTimeFormatOptions,
) {
  return new Intl.DateTimeFormat(locale, {
    timeZone,
    ...options,
  }).format(date);
}

export function capitalize(text: string, locale: string) {
  return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
}

/** Portuguese says "terça", leaving out "-feira". */
function withoutFeira(text: string, locale: string) {
  return locale === "pt" ? text.replace("-feira", "") : text;
}

/** "sábado", "Saturday". */
export function weekday(date: Date, locale: string, timeZone: string) {
  return withoutFeira(
    format(date, locale, timeZone, { weekday: "long" }),
    locale,
  );
}

const SINGULAR: Record<string, string> = { às: "à", das: "da", as: "a" };

/**
 * A translated sentence with times in it. Portuguese takes the singular article
 * before the hours 00 and 01: "à 01:50", "da 00:00 às 02:00", "até a 01:00".
 */
export function withHourArticles(sentence: string, locale: string) {
  if (locale !== "pt") return sentence;
  return sentence.replace(
    /(?<!\p{L})(às|das|as)(?= 0[01]:\d{2})/gu,
    (article) => SINGULAR[article],
  );
}

/** "28 de set.", "Sep 28". */
export function shortDate(date: Date, locale: string, timeZone: string) {
  return format(date, locale, timeZone, { day: "numeric", month: "short" });
}

/** "15 de out. de 2026", "Oct 15, 2026". */
export function mediumDate(date: Date, locale: string, timeZone: string) {
  return format(date, locale, timeZone, { dateStyle: "medium" });
}

/** "10 de nov., 15:00". */
export function shortDateAndClock(
  date: Date,
  locale: string,
  timeZone: string,
) {
  return format(date, locale, timeZone, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
}

/** "Sábado, 14 de nov.", "Saturday, Nov 14". */
export function weekdayDate(date: Date, locale: string, timeZone: string) {
  const text = format(date, locale, timeZone, {
    weekday: "long",
    day: "numeric",
    month: "short",
  });
  return capitalize(withoutFeira(text, locale), locale);
}

export function shortZone(date: Date, locale: string, timeZone: string) {
  return timeZoneShortName(timeZone, locale, date);
}
