"use client";

import { Clock } from "@openstatus/icons";
import {
  StatusPageFooter,
  StatusPageFooterActions,
  StatusPageFooterContent,
} from "@openstatus/ui/components/blocks/status-page-footer";
import { cn } from "@openstatus/ui/lib/utils";

import { TimestampHoverCard } from "@/components/content/timestamp-hover-card";

export function PageFooter({
  className,
  ...props
}: React.ComponentProps<typeof StatusPageFooter>) {
  return (
    <StatusPageFooter
      className={cn(
        "w-full border-t group-data-[embed=true]/embed:border-t-0",
        className,
      )}
      {...props}
    />
  );
}

export function PageFooterContent({
  className,
  ...props
}: React.ComponentProps<typeof StatusPageFooterContent>) {
  return (
    <StatusPageFooterContent
      className={cn("group-data-[embed=true]/embed:justify-center", className)}
      {...props}
    />
  );
}

export function PageFooterActions({
  className,
  ...props
}: React.ComponentProps<typeof StatusPageFooterActions>) {
  return (
    <StatusPageFooterActions
      className={cn("group-data-[embed=true]/embed:hidden", className)}
      {...props}
    />
  );
}

/** The zone the page renders in; hovering shows `date` in each zone. */
export function PageFooterTimezone({
  className,
  timezone,
  ...props
}: Omit<React.ComponentProps<typeof TimestampHoverCard>, "children"> & {
  timezone: string;
}) {
  return (
    <TimestampHoverCard
      side="top"
      align="end"
      className={cn(
        "text-muted-foreground/70 mr-2 flex items-center gap-1.5",
        className,
      )}
      {...props}
    >
      <Clock className="size-3" />
      <span className="font-mono text-xs">{timezone}</span>
    </TimestampHoverCard>
  );
}
