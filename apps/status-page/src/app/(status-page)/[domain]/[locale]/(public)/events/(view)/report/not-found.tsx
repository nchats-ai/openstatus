"use client";

import { useExtracted } from "next-intl";

import { StatusBlankEvents } from "@/components/content/status/blank";

export default function ReportNotFound() {
  const t = useExtracted();
  return (
    <StatusBlankEvents
      title={t("Report not found")}
      description={t("The report you are looking for does not exist.")}
    />
  );
}
