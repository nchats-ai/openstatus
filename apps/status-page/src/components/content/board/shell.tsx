"use client";

import { useInEmbed } from "@/components/content/layout/embed-shell";
import { PageMain, PageShell } from "@/components/content/layout/page-shell";

/**
 * The page's frame: header, main and footer on the drawing's ground. An embed
 * is the host's page, so it keeps the plain shell, outside `.sp`.
 */
export function BoardShell(
  props: Omit<React.ComponentProps<"div">, "className">,
) {
  if (useInEmbed()) return <PageShell {...props} />;
  return <div data-slot="board-shell" className="sp" {...props} />;
}

export function BoardMain(
  props: Omit<React.ComponentProps<"main">, "className">,
) {
  if (useInEmbed()) return <PageMain {...props} />;
  return <main data-slot="board-main" className="sp-main" {...props} />;
}

/**
 * Around the pieces of a page that also shows in an embed: there the plain
 * shell is outside `.sp`, so they bring the board's type and colours with them,
 * without its ground.
 */
export function BoardGround({ children }: { children: React.ReactNode }) {
  if (!useInEmbed()) return children;
  return (
    <div data-slot="board-ground" className="sp sp-embed">
      {children}
    </div>
  );
}

/** The statement on the left, the content on the right; one column when narrow. */
export function BoardFrame({
  statement,
  children,
}: {
  statement: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <BoardGround>
      <div data-slot="board-frame" className="b-grid">
        {statement}
        <div className="b-main">{children}</div>
      </div>
    </BoardGround>
  );
}
