"use client";

import { Tabs, TabsContent } from "@openstatus/ui/components/ui/tabs";

import { Link } from "@/components/common/link";

import { Card } from "./card";
import { PillRow, ServiceChip } from "./pills";

/** Tabs around a board frame: their own box stays out of the layout. */
export function HistoryTabs(
  props: Omit<React.ComponentProps<typeof Tabs>, "className">,
) {
  return <Tabs className="contents" {...props} />;
}

export function HistoryPanel({
  value,
  empty,
  children,
}: {
  value: string;
  /** Nothing in it takes the focus, so the panel itself does. */
  empty: boolean;
  children: React.ReactNode;
}) {
  return (
    <TabsContent className="b-main" value={value} tabIndex={empty ? 0 : -1}>
      {children}
    </TabsContent>
  );
}

export function HistoryMonth({
  label,
  rows,
}: {
  label: string;
  rows: {
    id: number;
    href: string;
    title: string;
    pill: React.ReactNode;
    meta: string;
    services: { id: number; name: string }[];
  }[];
}) {
  return (
    <Card roomy>
      <h2 className="sp-month">{label}</h2>
      {rows.map((row) => (
        <Link
          key={row.id}
          className="sp-hrow"
          variant="unstyled"
          href={row.href}
        >
          <b>{row.title}</b>
          {row.pill}
          <small>{row.meta}</small>
          {row.services.length > 0 ? (
            <PillRow>
              {row.services.map((service) => (
                <ServiceChip key={service.id}>{service.name}</ServiceChip>
              ))}
            </PillRow>
          ) : null}
        </Link>
      ))}
    </Card>
  );
}
