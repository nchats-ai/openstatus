"use client";

import { useExtracted } from "next-intl";

import { StatusBlankMonitors } from "@/components/content/status/blank";

export default function MonitorNotFound() {
  const t = useExtracted();
  return (
    <StatusBlankMonitors
      title={t("Monitor not found")}
      description={t("The monitor you are looking for does not exist.")}
    />
  );
}
