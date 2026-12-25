"use client";

import { useStatusBlocksLabels } from "@openstatus/ui/components/blocks/status-i18n";
import type {
  StatusMaintenanceStatus,
  StatusReportUpdateType,
} from "@openstatus/ui/components/blocks/status.types";

import type { ComponentState } from "@/lib/home-summary";

import { BoardIcon, type BoardIconName } from "./icons";

type PillTone = "published" | "training" | "bot" | "waiting";
type Look = [PillTone, BoardIconName];

const STATE: Record<ComponentState, Look> = {
  operational: ["published", "check_circle"],
  degraded_performance: ["training", "warning"],
  partial_outage: ["training", "error"],
  major_outage: ["waiting", "cancel"],
  maintenance: ["bot", "construction"],
};

const STAGE: Record<StatusReportUpdateType, Look> = {
  investigating: ["waiting", "search"],
  identified: ["training", "flag"],
  monitoring: ["bot", "visibility"],
  resolved: ["published", "task_alt"],
};

const MAINTENANCE: Record<StatusMaintenanceStatus, Look> = {
  scheduled: ["bot", "schedule"],
  in_progress: ["bot", "autorenew"],
  completed: ["published", "task_alt"],
};

function Pill({
  look: [tone, icon],
  children,
}: {
  look: Look;
  children: React.ReactNode;
}) {
  return (
    <span data-slot="board-pill" className={`sp-pill ${tone}`}>
      <BoardIcon name={icon} size="xs" />
      {children}
    </span>
  );
}

/** A component's state now; with `name`, an event's impact on it. */
export function StatePill({
  state,
  name,
}: {
  state: ComponentState;
  name?: string;
}) {
  const labels = useStatusBlocksLabels();
  const label =
    state === "maintenance"
      ? labels.systemStatus.info.short
      : labels.componentImpact[state];
  return <Pill look={STATE[state]}>{name ? `${name} · ${label}` : label}</Pill>;
}

export function StagePill({ stage }: { stage: StatusReportUpdateType }) {
  const { incidentStatus } = useStatusBlocksLabels();
  return <Pill look={STAGE[stage]}>{incidentStatus[stage]}</Pill>;
}

export function MaintenancePill({
  status,
}: {
  status: StatusMaintenanceStatus;
}) {
  const { maintenanceStatus } = useStatusBlocksLabels();
  return <Pill look={MAINTENANCE[status]}>{maintenanceStatus[status]}</Pill>;
}

export function PillRow({ children }: { children: React.ReactNode }) {
  return (
    <div data-slot="board-pill-row" className="sp-pills">
      {children}
    </div>
  );
}

/** A service an event names, with no state to say. */
export function ServiceChip({ children }: { children: React.ReactNode }) {
  return (
    <span data-slot="board-service-chip" className="sp-chip">
      {children}
    </span>
  );
}
