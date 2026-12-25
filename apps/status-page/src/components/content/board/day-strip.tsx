"use client";

import { useExtracted } from "next-intl";
import { Fragment, useEffect, useId, useRef, useState } from "react";

import type { DayKind } from "@/lib/day-kind";

import { BoardIcon, type BoardIconName } from "./icons";

export interface StripDay {
  kind: DayKind;
  /** Formatted. */
  date: string;
  events?: { title: string; meta?: string }[];
}

const ICONS: Record<DayKind, BoardIconName> = {
  clear: "check_circle",
  degraded: "warning",
  outage: "cancel",
  maintenance: "construction",
  empty: "remove",
};

function useDayLabels(): Record<DayKind, string> {
  const t = useExtracted();
  return {
    clear: t("No published incident"),
    degraded: t("Degraded or partial"),
    outage: t("Major outage"),
    maintenance: t("Maintenance"),
    empty: t("No data"),
  };
}

export function Legend({ kinds }: { kinds: DayKind[] }) {
  const labels = useDayLabels();
  return (
    <ul data-slot="board-legend" className="sp-legend">
      {kinds.map((kind) => (
        <li key={kind}>
          <span className="sp-strip" aria-hidden="true">
            <span className="sp-day" data-kind={kind} />
          </span>
          {labels[kind]}
        </li>
      ))}
    </ul>
  );
}

function useStripSummary(days: StripDay[], since?: string) {
  const t = useExtracted();
  // only today has anything to say
  if (since && days.filter((day) => day.kind !== "empty").length === 1) {
    return t("No data before {date}", { date: since });
  }
  const count = days.filter(
    (day) => day.kind === "degraded" || day.kind === "outage",
  ).length;
  const total = String(days.length);
  if (count === 0) {
    return t("No published incident in {days} days", { days: total });
  }
  return count === 1
    ? t("1 day with an incident in {days} days", { days: total })
    : t("{count} days with an incident in {days} days", {
        count: String(count),
        days: total,
      });
}

/** Which edge of its day the card lines up with, so it stays inside the page. */
function placement(index: number, length: number) {
  const at = (days: number) => `${(days / length) * 100}%`;
  if (index < length / 3) return { align: "start", style: { left: at(index) } };
  if (index >= (length * 2) / 3) {
    return { align: "end", style: { right: at(length - 1 - index) } };
  }
  return { align: "center", style: { left: at(index + 0.5) } };
}

/**
 * Follows the presses on the page from the moment a day's card opens, and
 * closes it for one elsewhere. On a phone the card is in the page and closing
 * it moves what is below, so it waits for the end of the press: a tap hits only
 * what was under it.
 */
export function followPresses({
  pressing,
  isElsewhere,
  isCardInPage,
  closeCard,
}: {
  /** A press is under way that must find the page where it is. */
  pressing: { current: boolean };
  /** Whether it is something outside the strip and its card. */
  isElsewhere: (target: EventTarget | null) => boolean;
  isCardInPage: () => boolean;
  closeCard: () => void;
}) {
  pressing.current = false;

  const press = (event: PointerEvent) => {
    // only the main button ends in a click
    pressing.current = event.button === 0 && isCardInPage();
    if (pressing.current) return;
    // a tap elsewhere does not always blur the day on touch screens
    if (isElsewhere(event.target)) closeCard();
  };
  // not every browser clicks on plain content, so the lifted finger closes
  // the card there, and the click that may follow is called off
  const lift = (event: TouchEvent) => {
    if (!pressing.current || !event.cancelable) return;
    if (!isElsewhere(event.target)) return;
    if (event.target instanceof Element && event.target.closest("a, button"))
      return;
    event.preventDefault();
    pressing.current = false;
    closeCard();
  };
  const click = (event: MouseEvent) => {
    if (!pressing.current) return;
    pressing.current = false;
    if (isElsewhere(event.target)) closeCard();
  };
  // a press that ends in no click, as a scroll, closes the card only if it took
  // the focus from its day
  const drop = () => {
    if (!pressing.current) return;
    pressing.current = false;
    if (isElsewhere(document.activeElement)) closeCard();
  };
  // not every press without a click says that it is over, the next key does
  const key = (event: KeyboardEvent) => {
    if (!event.repeat) drop();
  };
  document.addEventListener("pointerdown", press);
  document.addEventListener("touchend", lift);
  document.addEventListener("click", click);
  document.addEventListener("pointercancel", drop);
  document.addEventListener("keydown", key);
  return () => {
    document.removeEventListener("pointerdown", press);
    document.removeEventListener("touchend", lift);
    document.removeEventListener("click", click);
    document.removeEventListener("pointercancel", drop);
    document.removeEventListener("keydown", key);
  };
}

/**
 * One mark per day, oldest first. One tab stop: the arrows, Home and End move
 * between days; focus, hover or a tap opens the day's card and Escape closes it.
 * The card floats over the strip; on a phone it opens under it, in the page.
 */
export function DayStrip({
  name,
  days,
  since,
}: {
  name: string;
  days: StripDay[];
  /** The date the page publishes since, formatted. */
  since?: string;
}) {
  const id = useId();
  const labels = useDayLabels();
  const summary = useStripSummary(days, since);
  const [moved, setMoved] = useState<number>();
  const [open, setOpen] = useState<number>();
  const group = useRef<HTMLDivElement>(null);
  const pressing = useRef(false);
  // the tab stop is the newest day until the reader moves it
  const stop = Math.min(moved ?? days.length - 1, days.length - 1);
  const shown = open === undefined ? undefined : days[open];

  useEffect(() => {
    if (open === undefined) return;
    const card = group.current?.querySelector('[role="tooltip"]');
    // a tapped or focused day's card can open past the screen's edge, where a
    // swipe to reach it would close it; a hover must not move the page
    if (document.activeElement?.getAttribute("aria-describedby") === id) {
      card?.scrollIntoView({ block: "nearest" });
    }
    const closeCard = () => setOpen(undefined);
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeCard();
    };
    const unfollow = followPresses({
      pressing,
      isElsewhere: (target) =>
        target instanceof Element && !group.current?.contains(target),
      isCardInPage: () =>
        card ? getComputedStyle(card).position === "static" : false,
      closeCard,
    });
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("keydown", escape);
      unfollow();
    };
  }, [open, id]);

  function move(event: React.KeyboardEvent<HTMLButtonElement>, index: number) {
    const target = new Map([
      ["ArrowLeft", index - 1],
      ["ArrowRight", index + 1],
      ["Home", 0],
      ["End", days.length - 1],
    ]).get(event.key);
    if (target === undefined) return;
    event.preventDefault();
    const day = event.currentTarget.parentElement?.children.item(target);
    if (day instanceof HTMLElement) day.focus();
  }

  return (
    <div
      ref={group}
      data-slot="board-day-strip"
      className="sp-days"
      role="group"
      aria-label={`${name}: ${summary}`}
      onPointerLeave={(event) => {
        if (event.pointerType === "mouse") setOpen(undefined);
      }}
    >
      <div className="sp-strip">
        {days.map((day, index) => {
          const isOpen = open === index;
          return (
            <button
              key={day.date}
              type="button"
              className="sp-day"
              data-kind={day.kind}
              data-open={isOpen}
              tabIndex={index === stop ? 0 : -1}
              aria-label={`${day.date}: ${labels[day.kind]}`}
              aria-describedby={isOpen ? id : undefined}
              onFocus={() => {
                setMoved(index);
                setOpen(index);
              }}
              onBlur={() => {
                if (!pressing.current) setOpen(undefined);
              }}
              onPointerEnter={(event) => {
                if (event.pointerType === "mouse") setOpen(index);
              }}
              // Safari gives a tapped button no focus of its own
              onClick={(event) => {
                event.currentTarget.focus();
                setOpen(index);
              }}
              onKeyDown={(event) => move(event, index)}
            />
          );
        })}
      </div>
      {open !== undefined && shown ? (
        <DayCard
          id={id}
          day={shown}
          label={labels[shown.kind]}
          {...placement(open, days.length)}
        />
      ) : null}
    </div>
  );
}

function DayCard({
  id,
  day,
  label,
  align,
  style,
}: {
  id: string;
  day: StripDay;
  label: string;
} & ReturnType<typeof placement>) {
  return (
    <div
      id={id}
      role="tooltip"
      className="sp-tip"
      data-align={align}
      style={style}
      // a press on the card leaves the focus on its day
      onMouseDown={(event) => event.preventDefault()}
    >
      <b>{day.date}</b>
      <span>
        <BoardIcon name={ICONS[day.kind]} size="xs" />
        {label}
      </span>
      {day.events?.map((event, position) => (
        <Fragment key={position}>
          <span>{event.title}</span>
          {event.meta ? <small>{event.meta}</small> : null}
        </Fragment>
      ))}
    </div>
  );
}
