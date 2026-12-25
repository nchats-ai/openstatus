"use client";

import { useExtracted } from "next-intl";

import { useTakesFocus } from "@/hooks/use-takes-focus";
import type { Tone } from "@/lib/home-summary";

import { BoardIcon, type BoardIconName } from "./icons";
import { BoardGround } from "./shell";
import { unbroken } from "./unbroken";

/** A page with one message: an icon, a title, one sentence, its buttons. */
export function Solo({
  tone,
  icon,
  spin = false,
  title,
  text,
  notice,
  takesFocus = false,
  children,
}: {
  tone: Tone;
  icon: BoardIconName;
  spin?: boolean;
  title: string;
  text?: string;
  /** What just happened, above the buttons. */
  notice?: React.ReactNode;
  /** For a message that replaces the button the visitor pressed. */
  takesFocus?: boolean;
  /** The buttons. */
  children?: React.ReactNode;
}) {
  const heading = useTakesFocus<HTMLHeadingElement>(takesFocus, title);

  return (
    <BoardGround>
      <div data-slot="board-solo" className="sp-solo">
        <section className={`sp-card tone-${tone}`} role="status">
          <span className="b-ico">
            <BoardIcon name={icon} size="lg" spin={spin} />
          </span>
          <h1 {...heading}>{title}</h1>
          {text ? <p>{unbroken(text)}</p> : null}
          {notice}
          {children ? <div className="sp-row">{children}</div> : null}
        </section>
      </div>
    </BoardGround>
  );
}

/** The one message of a page still being read. */
export function SoloLoading() {
  const t = useExtracted();
  return (
    <Solo tone="none" icon="progress_activity" spin title={t("Loading…")} />
  );
}
