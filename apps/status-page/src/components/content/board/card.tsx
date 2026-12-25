import { BoardIcon, type BoardIconName } from "./icons";

export function Card({
  roomy = false,
  children,
}: {
  /** The calendar's and the timeline's wider padding. */
  roomy?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section
      data-slot="board-card"
      className={roomy ? "sp-card b-pad" : "sp-card"}
    >
      {children}
    </section>
  );
}

/** A title row with something at its end, like the calendar's legend. */
export function CardHeader({ children }: { children: React.ReactNode }) {
  return (
    <div data-slot="board-card-header" className="sp-card-hd">
      {children}
    </div>
  );
}

export function CardTitle({
  icon,
  as: Heading = "h2",
  children,
}: {
  icon: BoardIconName;
  as?: "h2" | "h3";
  children: React.ReactNode;
}) {
  return (
    <Heading data-slot="board-card-title" className="sp-h2">
      <BoardIcon name={icon} size="sm" />
      {children}
    </Heading>
  );
}

/** A section with nothing in it: one sentence and an icon. */
export function EmptyLine({
  icon,
  children,
}: {
  icon: BoardIconName;
  children: React.ReactNode;
}) {
  return (
    <p data-slot="board-empty-line" className="sp-none">
      <BoardIcon name={icon} size="sm" />
      <span>{children}</span>
    </p>
  );
}
