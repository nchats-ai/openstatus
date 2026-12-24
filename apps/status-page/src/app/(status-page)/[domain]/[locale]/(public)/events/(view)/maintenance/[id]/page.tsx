"use client";

import { Stack } from "@openstatus/ui/components/custom/stack";
import { useQuery } from "@tanstack/react-query";
import { useParams } from "next/navigation";

import MaintenanceNotFound from "@/app/(status-page)/[domain]/[locale]/(public)/events/(view)/maintenance/not-found";
import { ButtonBack } from "@/components/common/button/back";
import { ButtonCopyLink } from "@/components/common/button/copy-link";
import { PageToolbar } from "@/components/content/layout/page-shell";
import {
  StatusEvent,
  StatusEventAffected,
  StatusEventAffectedBadge,
  StatusEventAside,
  StatusEventContent,
  StatusEventDate,
  StatusEventTimelineMaintenance,
  StatusEventTitle,
} from "@/components/status-page/status-events";
import { useTRPC } from "@/lib/trpc/client";

export default function MaintenancePage() {
  const trpc = useTRPC();
  const { id, domain } = useParams<{ id: string; domain: string }>();
  const { data: maintenance } = useQuery(
    trpc.statusPage.getMaintenance.queryOptions({
      id: Number(id),
      slug: domain,
    }),
  );

  if (!maintenance) return <MaintenanceNotFound />;

  return (
    <Stack gap="4">
      <PageToolbar>
        <ButtonBack href="../" />
        <ButtonCopyLink />
      </PageToolbar>
      <StatusEvent>
        <StatusEventAside>
          <StatusEventDate date={maintenance.from} />
        </StatusEventAside>
        <StatusEventContent hoverable={false}>
          <StatusEventTitle>{maintenance.title}</StatusEventTitle>
          <StatusEventAffected>
            {maintenance.maintenancesToPageComponents.map((affected) => (
              <StatusEventAffectedBadge key={affected.pageComponent.id}>
                {affected.pageComponent.name}
              </StatusEventAffectedBadge>
            ))}
          </StatusEventAffected>
          <StatusEventTimelineMaintenance maintenance={maintenance} />
        </StatusEventContent>
      </StatusEvent>
    </Stack>
  );
}
