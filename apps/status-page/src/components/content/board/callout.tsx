import { useTakesFocus } from "@/hooks/use-takes-focus";

import { BoardIcon, type BoardIconName } from "./icons";

const ICONS = {
  note: "info",
  ok: "check_circle",
  warn: "schedule",
  err: "error",
} as const satisfies Record<string, BoardIconName>;

/** A sentence about what just happened, above the fields it is about. */
export function Callout({
  kind,
  takesFocus = false,
  children,
}: {
  kind: keyof typeof ICONS;
  /** For a message that ends what the visitor pressed: the focus reads it out. */
  takesFocus?: boolean;
  children: React.ReactNode;
}) {
  const box = useTakesFocus<HTMLDivElement>(takesFocus);
  const announced = kind === "ok" ? "status" : "alert";
  return (
    <div
      {...box}
      data-slot="board-callout"
      className={`sp-callout ${kind}`}
      role={takesFocus ? undefined : announced}
    >
      <BoardIcon name={ICONS[kind]} size="sm" />
      <span>{children}</span>
    </div>
  );
}
