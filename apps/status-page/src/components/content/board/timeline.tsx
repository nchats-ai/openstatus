import { ProcessMessage } from "@/components/content/process-message";
import type { Tone } from "@/lib/home-summary";

import { Card, CardHeader, CardTitle } from "./card";

/** An event's markdown, set as the board sets text. */
export function EventText({
  lead = false,
  children,
}: {
  /** Under a statement's title. */
  lead?: boolean;
  children: string;
}) {
  return (
    <div
      data-slot="board-event-text"
      className={lead ? "sp-text lead" : "sp-text"}
    >
      <ProcessMessage value={children} />
    </div>
  );
}

/** The updates of one event, in the order given. */
export function UpdatesCard({
  title,
  order,
  updates,
}: {
  title: string;
  /** Said at the title's right. */
  order: string;
  updates: {
    id: number;
    date: Date;
    time: string;
    dot: Tone;
    pill: React.ReactNode;
    message: string;
    impacts?: React.ReactNode;
  }[];
}) {
  return (
    <Card roomy>
      <CardHeader>
        <CardTitle icon="forum">{title}</CardTitle>
        <span className="sp-when">{order}</span>
      </CardHeader>
      <ol className="sp-timeline">
        {updates.map((update) => (
          <li key={update.id} className="sp-tl" data-dot={update.dot}>
            <div className="sp-tl-head">
              {update.pill}
              <time dateTime={update.date.toISOString()}>{update.time}</time>
            </div>
            <EventText>{update.message}</EventText>
            {update.impacts}
          </li>
        ))}
      </ol>
    </Card>
  );
}
