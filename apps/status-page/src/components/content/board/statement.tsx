import type { Tone } from "@/lib/home-summary";

import { BoardIcon, type BoardIconName } from "./icons";

/** What the page is about, with what is open under it. */
export function Statement({
  tone,
  icon,
  spin = false,
  eyebrow,
  title,
  lead,
  when,
  back,
  actions,
  long = false,
  children,
}: {
  tone: Tone;
  icon: BoardIconName;
  spin?: boolean;
  eyebrow: string;
  title: string;
  lead?: React.ReactNode;
  when?: React.ReactNode;
  back?: React.ReactNode;
  actions?: React.ReactNode;
  /** An event's title, set smaller than the home's answer. */
  long?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <section
      data-slot="board-statement"
      className={`b-state tone-${tone}${long ? " sub" : ""}`}
    >
      {back ? <div className="b-back">{back}</div> : null}
      <span className="b-ico">
        <BoardIcon name={icon} size="lg" spin={spin} />
      </span>
      <p className="b-eyebrow">{eyebrow}</p>
      {/* only the answer itself is announced when it changes */}
      <div className="b-live" role="status">
        <h1>{title}</h1>
        {lead ? <p className="lead">{lead}</p> : null}
      </div>
      {children}
      {when ? <span className="sp-when">{when}</span> : null}
      {actions ? <div className="b-acts">{actions}</div> : null}
    </section>
  );
}

/** An open event under the statement, edged in its own tone. */
export function StatementNow({
  tone,
  children,
}: {
  tone: Tone;
  children: React.ReactNode;
}) {
  return (
    <div data-slot="board-statement-now" className={`b-now tone-${tone}`}>
      {children}
    </div>
  );
}
