"use client";

import { cn } from "@openstatus/ui/lib/utils";
import { cloneElement, createContext, useContext } from "react";

import { ALL_EMBED_SECTIONS, useEmbed } from "@/hooks/use-embed";
import type { EmbedSection } from "@/lib/embed-params";

const InEmbed = createContext(false);

/** Whether an embed's shell is around, without reading the address. */
export function useInEmbed() {
  return useContext(InEmbed);
}

export function EmbedShell({
  children,
  className,
  ...props
}: React.ComponentProps<"div">) {
  const { mode, sections } = useEmbed();
  const hideAttrs = ALL_EMBED_SECTIONS.reduce<Record<string, "true">>(
    (acc, section) => {
      if (!sections.includes(section)) acc[`data-hide-${section}`] = "true";
      return acc;
    },
    {},
  );

  return (
    <div
      {...props}
      data-embed={mode ? "true" : undefined}
      className={cn("group/embed", className)}
      {...hideAttrs}
    >
      <InEmbed.Provider value={Boolean(mode)}>{children}</InEmbed.Provider>
    </div>
  );
}

const HIDE_WHEN = {
  title: "group-data-[hide-title=true]/embed:hidden",
  banner: "group-data-[hide-banner=true]/embed:hidden",
  components: "group-data-[hide-components=true]/embed:hidden",
  feed: "group-data-[hide-feed=true]/embed:hidden",
} as const satisfies Record<EmbedSection, string>;

/** Hides its single child when the embed leaves any of the sections out. */
export function EmbedHidden({
  when,
  children,
}: {
  when: EmbedSection | EmbedSection[];
  children: React.ReactElement<{ className?: string }>;
}) {
  const sections = Array.isArray(when) ? when : [when];
  return cloneElement(children, {
    className: cn(
      children.props.className,
      sections.map((section) => HIDE_WHEN[section]),
    ),
  });
}
