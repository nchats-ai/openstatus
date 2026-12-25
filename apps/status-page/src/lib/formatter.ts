import { TZDate } from "@date-fns/tz";
import { timeZoneShortName } from "@openstatus/utils";

/**
 * Numbers and compact stamps are written the en-US way for every page language
 * except Portuguese, which gets pt-BR.
 */
export function numberLocale(locale?: string) {
  return locale === "pt" ? "pt-BR" : "en-US";
}

/** Portuguese says "Horário de Brasília", without the engine's "Padrão". */
function withoutStandard(zone: string, locale: string) {
  return locale === "pt" ? zone.replace("Horário Padrão ", "Horário ") : zone;
}

/** A zone as the footer names it, e.g. "Horário de Brasília (BRT)". */
export function zoneName(timeZone: string, locale: string, at: Date) {
  const long = new Intl.DateTimeFormat(locale, {
    timeZone,
    timeZoneName: "longGeneric",
  })
    .formatToParts(at)
    .find((part) => part.type === "timeZoneName")?.value;
  const short = timeZoneShortName(timeZone, locale, at);
  return long ? `${withoutStandard(long, locale)} (${short})` : short;
}

/** The locale of stamps otherwise written in the viewer's browser locale. */
export function viewerLocale(locale?: string) {
  return locale === "pt" ? "pt-BR" : "default";
}

/** Localizes a ready-made percentage such as `99.98%` from the API. */
export function localizeUptime(uptime: string, locale?: string) {
  return locale === "pt" ? uptime.replace(".", ",") : uptime;
}

export function formatMilliseconds(ms: number, locale?: string) {
  if (ms > 1000) {
    return `${Intl.NumberFormat(numberLocale(locale), {
      style: "unit",
      unit: "second",
      maximumFractionDigits: 2,
    }).format(ms / 1000)}`;
  }

  return `${Intl.NumberFormat(numberLocale(locale), {
    style: "unit",
    unit: "millisecond",
    maximumFractionDigits: 0,
  }).format(ms)}`;
}

export function formatMillisecondsRange(
  min: number,
  max: number,
  locale?: string,
) {
  // Both above 1000ms: share the seconds unit, so only `max` carries it.
  if (min > 1000 && max > 1000) {
    return `${formatNumber(min / 1000, { maximumFractionDigits: 2 }, locale)} - ${formatMilliseconds(max, locale)}`;
  }

  // Both below 1000ms: share the milliseconds unit, so only `max` carries it.
  if (min < 1000 && max < 1000) {
    return `${formatNumber(min, undefined, locale)} - ${formatMilliseconds(max, locale)}`;
  }

  // Mixed: format each endpoint with its own unit.
  return `${formatMilliseconds(min, locale)} - ${formatMilliseconds(max, locale)}`;
}

export function formatPercentage(
  value: number,
  fractionDigits = 3,
  locale?: string,
) {
  if (Number.isNaN(value)) return "100%";
  return `${Intl.NumberFormat(numberLocale(locale), {
    style: "percent",
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(value)}`;
}

export function formatNumber(
  value: number,
  options?: Intl.NumberFormatOptions,
  locale?: string,
) {
  return `${Intl.NumberFormat(numberLocale(locale), options).format(value)}`;
}

/** `14:41`, on the 24-hour clock. */
export function formatClock(date: Date, locale: string, timeZone: string) {
  return date.toLocaleTimeString(locale, {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
}

/** `Nov 11, 2026, 09:42 (BRT)`, the date and time an event page states. */
export function formatStamp(date: Date, locale: string, timeZone: string) {
  const day = formatDate(date, { month: "short", locale, timeZone });
  const zone = timeZoneShortName(timeZone, locale, date);
  return `${day}, ${formatClock(date, locale, timeZone)} (${zone})`;
}

// TODO: think of supporting custom formats

// All status-page timestamps render in the page's zone (UTC unless the page
// says otherwise) so every viewer sees the same time; the StatusTimestamp hover
// card surfaces the viewer's local timezone on demand.

// Day boundaries are built with TZDate directly: date-fns 3.6 helpers work in
// the machine's zone.
function dayStartMs(date: Date, timeZone: string, dayOffset = 0): number {
  const d = new TZDate(date, timeZone);
  return new TZDate(
    d.getFullYear(),
    d.getMonth(),
    d.getDate() + dayOffset,
    timeZone,
  ).getTime();
}

function isStartOfDay(date: Date, timeZone: string) {
  return dayStartMs(date, timeZone) === date.getTime();
}

function isEndOfDay(date: Date, timeZone: string) {
  return dayStartMs(date, timeZone, 1) - 1 === date.getTime();
}

export function isSameDay(a: Date, b: Date, timeZone: string) {
  return dayStartMs(a, timeZone) === dayStartMs(b, timeZone);
}

export function formatDate(
  date: Date,
  options?: Intl.DateTimeFormatOptions & { locale?: string },
) {
  const { locale, timeZone = "UTC", ...rest } = options ?? {};
  return date.toLocaleDateString(locale, {
    year: "numeric",
    month: "long",
    day: "numeric",
    ...rest,
    timeZone,
  });
}

export function formatDateTime(date: Date, locale?: string, timeZone = "UTC") {
  return date.toLocaleDateString(locale, {
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    timeZone,
  });
}

export function formatTime(date: Date, locale?: string, timeZone = "UTC") {
  return date.toLocaleTimeString(locale, {
    hour: "numeric",
    minute: "numeric",
    timeZone,
  });
}

/**
 * Compact banner stamp, `Oct 03, 2026 14:41` (`:05` with seconds), in
 * `timeZone`; `03 de out. de 2026 14:41` for a Portuguese page.
 */
export function formatTimestamp(
  date: Date,
  timeZone = "UTC",
  withSeconds = false,
  locale?: string,
) {
  const parts = new Intl.DateTimeFormat(numberLocale(locale), {
    timeZone,
    hourCycle: "h23",
    month: "short",
    day: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    ...(withSeconds && { second: "2-digit" }),
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "";
  const day =
    locale === "pt"
      ? `${part("day")} de ${part("month")} de ${part("year")}`
      : `${part("month")} ${part("day")}, ${part("year")}`;
  const stamp = `${day} ${part("hour")}:${part("minute")}`;
  return withSeconds ? `${stamp}:${part("second")}` : stamp;
}

/**
 * Returns the start/end of a closed range as separate strings, collapsing the
 * `to` side to a time-only render when `from` and `to` fall on the same day.
 * Use `formatDateRange` for open-ended cases (`Until …` / `Since …`).
 */
export function formatDateRangeParts(
  from: Date,
  to: Date,
  locale?: string,
  timeZone = "UTC",
): { from: string; to: string } {
  if (isSameDay(from, to, timeZone)) {
    return {
      from: formatDateTime(from, locale, timeZone),
      to: formatTime(to, locale, timeZone),
    };
  }
  const isFromStartDay = isStartOfDay(from, timeZone);
  const isToEndDay = isEndOfDay(to, timeZone);
  if (isFromStartDay && isToEndDay) {
    return {
      from: formatDate(from, { locale, timeZone }),
      to: formatDate(to, { locale, timeZone }),
    };
  }
  return {
    from: formatDateTime(from, locale, timeZone),
    to: formatDateTime(to, locale, timeZone),
  };
}

export function formatDateRange(
  from?: Date,
  to?: Date,
  locale?: string,
  timeZone = "UTC",
) {
  const sameDay = from && to && isSameDay(from, to, timeZone);
  const isFromStartDay = from && isStartOfDay(from, timeZone);
  const isToEndDay = to && isEndOfDay(to, timeZone);

  if (sameDay) {
    if (from.getTime() === to.getTime()) {
      return formatDateTime(from, locale, timeZone);
    }
    if (from && to) {
      return `${formatDateTime(from, locale, timeZone)} - ${formatTime(to, locale, timeZone)}`;
    }
  }

  if (from && to) {
    if (isFromStartDay && isToEndDay) {
      return `${formatDate(from, { locale, timeZone })} - ${formatDate(to, { locale, timeZone })}`;
    }
    return `${formatDateTime(from, locale, timeZone)} - ${formatDateTime(to, locale, timeZone)}`;
  }

  const words =
    locale === "pt"
      ? { until: "Até", since: "Desde", always: "Todo o período" }
      : { until: "Until", since: "Since", always: "All time" };

  if (to) {
    return `${words.until} ${formatDateTime(to, locale, timeZone)}`;
  }

  if (from) {
    return `${words.since} ${formatDateTime(from, locale, timeZone)}`;
  }

  return words.always;
}

export function formatDateForInput(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");

  return `${year}-${month}-${day}T${hours}:${minutes}`;
}
