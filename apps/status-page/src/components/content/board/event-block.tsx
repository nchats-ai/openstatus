import { Link } from "@/components/common/link";

import { BoardIcon, type BoardIconName } from "./icons";

/** One incident or maintenance: title, pills, what is said of it, its link. */
export function EventBlock({
  title,
  as: Heading = "h3",
  pills,
  link,
  children,
}: {
  title: string;
  as?: "h2" | "h3";
  pills?: React.ReactNode;
  link?: { href: string; label: string };
  children?: React.ReactNode;
}) {
  return (
    <div data-slot="board-event-block" className="sp-ev">
      <Heading className="sp-ev-title">{title}</Heading>
      {pills ? <div className="sp-pills">{pills}</div> : null}
      {children}
      {link ? (
        <Link className="sp-link" variant="unstyled" href={link.href}>
          {link.label}
          <BoardIcon name="arrow_forward" size="xs" />
        </Link>
      ) : null}
    </div>
  );
}

export function EventUpdate({
  label,
  children,
}: {
  label: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div data-slot="board-event-update" className="sp-upd">
      <small>{label}</small>
      <div className="sp-upd-text">{children}</div>
    </div>
  );
}

export function EventMeta({
  icon,
  children,
}: {
  icon?: BoardIconName;
  children: React.ReactNode;
}) {
  return (
    <span data-slot="board-event-meta" className="sp-ev-meta">
      {icon ? <BoardIcon name={icon} size="xs" /> : null}
      {children}
    </span>
  );
}
