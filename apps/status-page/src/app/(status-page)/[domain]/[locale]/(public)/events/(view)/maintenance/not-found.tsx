"use client";

import { useExtracted } from "next-intl";

import { StatusBlankEvents } from "@/components/content/status/blank";

export default function MaintenanceNotFound() {
  const t = useExtracted();
  return (
    <StatusBlankEvents
      title={t("Maintenance not found")}
      description={t("The maintenance you are looking for does not exist.")}
    />
  );
}
