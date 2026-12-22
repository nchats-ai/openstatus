/** @jsxRuntime automatic @jsxImportSource react */

import { z } from "zod";

import { Actions } from "./_components/actions";
import { subscriberCopy } from "./_components/copy";
import { Eyebrow } from "./_components/eyebrow";
import { Footer } from "./_components/footer";
import {
  formatDateTime,
  formatDateTimeRange,
  formatElapsed,
} from "./_components/format";
import { Heading } from "./_components/heading";
import { KeyValue } from "./_components/key-value";
import { emailLanguage } from "./_components/language";
import { Layout, statusPageBrand } from "./_components/layout";
import { Markdown } from "./_components/markdown";
import type { Tone } from "./_components/styles";

export const PageUpdateSchema = z.object({
  pageTitle: z.string(),
  /** The status page's default language. */
  locale: z.string().optional(),
  // statusReportStatus from db
  status: z.enum([
    "investigating",
    "identified",
    "monitoring",
    "resolved",
    "maintenance",
  ]),
  date: z.string(),
  message: z.string(),
  reportTitle: z.string(),
  pageComponents: z.array(z.string()),
  // pageComponentImpact from db; absent for maintenance and legacy reports
  componentImpacts: z
    .array(
      z.object({
        name: z.string(),
        impact: z.enum([
          "operational",
          "degraded_performance",
          "partial_outage",
          "major_outage",
        ]),
      }),
    )
    .optional(),
  unsubscribeUrl: z.url(),
  manageUrl: z.url(),
  statusPageUrl: z.url().optional(),
  /** 1-based position of this update within the report. */
  updateIndex: z.number().optional(),
  reportStartedAt: z.string().optional(),
  /** Maintenance window; `date` stays the timestamp of the update itself. */
  startsAt: z.string().optional(),
  endsAt: z.string().optional(),
});

export type PageUpdateProps = z.infer<typeof PageUpdateSchema>;

const statusTone = {
  investigating: "danger",
  identified: "warning",
  monitoring: "info",
  resolved: "success",
  maintenance: "info",
} satisfies Record<PageUpdateProps["status"], Tone>;

type Impact = NonNullable<
  PageUpdateProps["componentImpacts"]
>[number]["impact"];

const impactTone = {
  operational: "success",
  degraded_performance: "warning",
  partial_outage: "warning",
  major_outage: "danger",
} satisfies Record<Impact, Tone>;

function isDate(value: string) {
  return !Number.isNaN(new Date(value).getTime());
}

export function pageUpdatePreheader(
  props: Pick<
    PageUpdateProps,
    "status" | "pageTitle" | "pageComponents" | "locale"
  >,
): string {
  const copy = subscriberCopy[emailLanguage(props.locale)].update;
  const components =
    props.pageComponents.length > 0
      ? props.pageComponents.slice(0, 3).join(", ")
      : props.pageTitle;
  if (props.status === "resolved") return copy.resolvedPreview(components);
  if (props.status === "maintenance")
    return copy.maintenancePreview(components);
  return `${copy.componentLabel[props.status]}: ${components}.`;
}

function PageUpdateEmail({
  status,
  date,
  message,
  reportTitle,
  pageTitle,
  pageComponents,
  componentImpacts,
  unsubscribeUrl,
  manageUrl,
  statusPageUrl,
  updateIndex,
  reportStartedAt,
  startsAt,
  endsAt,
  locale,
}: PageUpdateProps) {
  const language = emailLanguage(locale);
  const copy = subscriberCopy[language].update;
  const tone = statusTone[status];
  const dated = isDate(date);
  // a maintenance shows its window where a report shows the update time;
  // legacy callers pass a pre-formatted window as `date`
  const when =
    startsAt && endsAt
      ? formatDateTimeRange(startsAt, endsAt, language)
      : dated
        ? formatDateTime(date, language)
        : date;
  const elapsed =
    dated && reportStartedAt && isDate(reportStartedAt)
      ? formatElapsed(reportStartedAt, date, language)
      : undefined;

  const links = [];
  if (unsubscribeUrl)
    links.push({ label: copy.unsubscribe, href: unsubscribeUrl });
  if (manageUrl) links.push({ label: copy.manage, href: manageUrl });

  return (
    <Layout
      language={language}
      preview={pageUpdatePreheader({
        status,
        pageTitle,
        pageComponents,
        locale,
      })}
      brand={statusPageBrand(
        pageTitle,
        statusPageUrl ?? manageUrl,
        undefined,
        language,
      )}
      pill={{ tone, label: copy.status[status] }}
      footer={
        <Footer
          language={language}
          reason={copy.reason(pageTitle)}
          links={links}
        />
      }
    >
      <Eyebrow
        items={[
          updateIndex ? copy.update(updateIndex) : undefined,
          when,
          elapsed && !["0m", "0min"].includes(elapsed)
            ? copy.elapsed(elapsed)
            : undefined,
        ]}
      />
      <Heading title={reportTitle} />
      {pageComponents.length > 0 ? (
        <KeyValue
          rows={pageComponents.map((name) => {
            const impact = componentImpacts?.find((c) => c.name === name);
            return {
              label: name,
              value: impact ? copy.impact[impact.impact] : null,
              tone: impact ? impactTone[impact.impact] : undefined,
            };
          })}
        />
      ) : null}
      <Markdown>{message}</Markdown>
      {statusPageUrl ? (
        <Actions primary={{ label: copy.action, href: statusPageUrl }} />
      ) : null}
    </Layout>
  );
}

PageUpdateEmail.PreviewProps = {
  pageTitle: "openstatus",
  reportTitle: "API unavailable — service partially restored",
  status: "monitoring",
  date: "2026-09-18T12:37:00Z",
  reportStartedAt: "2026-09-18T10:23:00Z",
  updateIndex: 3,
  message: `Queued workflows have drained and jobs are running normally again. One piece is still broken: publishing our GitHub Action returns 500s upstream, so new versions can't go live.

### What we're doing

- Working with GitHub Support on the Marketplace 500s.
- Retrying the publish job every 15 minutes.

### What you need to do

Nothing. Pin the previous action version if your pipeline is blocked — next update by **14:00 UTC**.
  `,
  pageComponents: ["openstatus API", "GitHub Runners", "Cache Action"],
  componentImpacts: [
    { name: "openstatus API", impact: "operational" },
    { name: "GitHub Runners", impact: "degraded_performance" },
    { name: "Cache Action", impact: "partial_outage" },
  ],
  statusPageUrl: "https://status.openstatus.dev",
  unsubscribeUrl:
    "https://status.openstatus.dev/unsubscribe/550e8400-e29b-41d4-a716-446655440000",
  manageUrl:
    "https://status.openstatus.dev/manage/550e8400-e29b-41d4-a716-446655440000",
} satisfies PageUpdateProps;

export default PageUpdateEmail;
