import NextLink from "next/link";

import { BoardIcon, type BoardIconName } from "./icons";

type Variant = "plain" | "primary" | "danger";

const CLASSES: Record<Variant, string> = {
  plain: "sp-btn",
  primary: "sp-btn primary",
  danger: "sp-btn danger",
};

function ignorePress(event: React.MouseEvent) {
  // of a submit button too
  event.preventDefault();
}

/** Passes every prop on, so it can be a dialog's trigger. */
export function BoardButton({
  variant = "plain",
  icon,
  busy = false,
  onClick,
  children,
  ...props
}: Omit<React.ComponentProps<"button">, "className" | "style"> & {
  variant?: Variant;
  icon?: BoardIconName;
  /**
   * What it asked for is under way: it turns, and takes no second press. It is
   * not `disabled`, which would drop the focus, nor `aria-busy`, which may keep
   * a live region around it from being read. Without an icon it turns in the
   * place of its words, which keeps its width.
   */
  busy?: boolean;
}) {
  const shown = busy ? "progress_activity" : icon;
  const words =
    busy && !icon ? <span className="sp-unseen">{children}</span> : children;
  return (
    <button
      type="button"
      {...props}
      onClick={busy ? ignorePress : onClick}
      aria-disabled={busy || undefined}
      data-busy={busy || undefined}
      className={CLASSES[variant]}
    >
      {shown ? <BoardIcon name={shown} size="sm" spin={busy} /> : null}
      {words}
    </button>
  );
}

export function BoardLinkButton({
  href,
  variant = "plain",
  icon,
  children,
}: {
  href: string;
  variant?: Variant;
  icon?: BoardIconName;
  children: React.ReactNode;
}) {
  return (
    <NextLink className={CLASSES[variant]} href={href}>
      {icon ? <BoardIcon name={icon} size="sm" /> : null}
      {children}
    </NextLink>
  );
}

/** A button that reads as a link, for a step back inside a dialog. */
export function BoardTextButton(
  props: Omit<React.ComponentProps<"button">, "className" | "style" | "type">,
) {
  return <button type="button" {...props} className="sp-textlink" />;
}
