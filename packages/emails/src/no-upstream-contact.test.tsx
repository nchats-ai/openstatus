/** @jsxRuntime automatic @jsxImportSource react */

// What the images send must not name OpenStatus' people, addresses or support.
// Every template is rendered, with the props of its caller, in each language it
// has, and every header of every send is read.
import "./test-preload.ts";
import { readdirSync } from "node:fs";
import { join } from "node:path";

import type * as React from "react";
import { render } from "react-email";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";

import CancellationScheduledEmail from "../emails/cancellation-scheduled";
import DashboardMagicLinkEmail from "../emails/dashboard-magic-link";
import FeedbackEmail from "../emails/feedback";
import FollowUpEmail from "../emails/followup";
import IncidentCommanderEmail from "../emails/incident-commander";
import MemberAccessEndingEmail from "../emails/member-access-ending";
import MemberRemovedEmail from "../emails/member-removed";
import MonitorAlertEmail from "../emails/monitor-alert";
import MonitorDeactivationEmail from "../emails/monitor-deactivation";
import MonitorPausedEmail from "../emails/monitor-paused";
import OwnershipTransferredEmail from "../emails/ownership-transferred";
import PageSubscriptionEmail from "../emails/page-subscription";
import PageUpdateEmail from "../emails/page-update";
import PlanDowngradedEmail from "../emails/plan-downgraded";
import PlanEndingSoonEmail from "../emails/plan-ending-soon";
import PlanRestoredEmail from "../emails/plan-restored";
import PlanTrimmedEmail from "../emails/plan-trimmed";
import PrivateLocationAlertEmail from "../emails/private-location-alert";
import SlackFeedbackEmail from "../emails/slack-feedback";
import StatusPageMagicLinkEmail from "../emails/status-page-magic-link";
import TeamInvitationEmail from "../emails/team-invitation";
import TeamInviteReminderEmail from "../emails/team-invite-reminder";
import TrialEndingEmail from "../emails/trial-ending";
import WebhookEndpointDisabledEmail from "../emails/webhook-endpoint-disabled";
import WelcomeEmail from "../emails/welcome";
import { EmailClient } from "./client";
import * as emails from "./index";
import { delivery, resend } from "./send";

const UPSTREAM =
  /openstatus\.(dev|com|io)|thibault|le ouay|ducasse|ping@|amelot|\bparis\b|co-founder|discord\.gg/i;

const loss = {
  monitorsDeactivated: 2,
  pagesDeleted: ["Acme EU"],
  keptPageTitle: "Acme",
  notificationsDeleted: 1,
  invitationsDeleted: 1,
  membersRemoved: 1,
  customDomains: ["status.acme.example.com"],
  sso: true,
};
const when = new Date("2026-09-25T00:00:00Z");
const later = new Date("2026-10-09T00:00:00Z");
const billing = {
  workspaceSlug: "acme",
  plan: "team",
  trialEnd: when,
  trimAt: later,
  loss,
};
const update = {
  pageTitle: "Acme",
  reportTitle: "API unavailable",
  status: "monitoring" as const,
  date: "2026-09-18T12:37:00Z",
  message: "We are on it.",
  pageComponents: ["API"],
  statusPageUrl: "https://status.example.com",
  unsubscribeUrl: "https://status.example.com/unsubscribe/t",
  manageUrl: "https://status.example.com/manage/t",
};
const link = "https://status.example.com/verify/t";

// keyed by template file, so a new template cannot go unread
const templates: Record<string, React.JSX.Element[]> = {
  "cancellation-scheduled": [
    <CancellationScheduledEmail
      plan="team"
      endsAt={when}
      trimAt={later}
      paused={["2 monitors get paused"]}
      trimmed={["1 member loses access"]}
    />,
  ],
  "dashboard-magic-link": [<DashboardMagicLinkEmail link={link} />],
  feedback: [<FeedbackEmail />],
  followup: [<FollowUpEmail />],
  "incident-commander": [
    <IncidentCommanderEmail
      incidentTitle="Checkout is failing"
      severity="critical"
      workspaceName="Acme"
      assignedBy="Sam"
      url="https://app.example.com/incidents/1"
    />,
  ],
  "member-access-ending": [
    <MemberAccessEndingEmail
      workspaceName="Acme"
      plan="team"
      endsAt={when}
      reason="cancellation"
      owners={["owner@example.com"]}
    />,
  ],
  "member-removed": [
    <MemberRemovedEmail workspaceName="Acme" reason="downgrade" owners={[]} />,
  ],
  "monitor-alert": (["alert", "degraded", "recovery"] as const).map((type) => (
    <MonitorAlertEmail type={type} monitorId={1} name="API" />
  )),
  "monitor-deactivation": [
    <MonitorDeactivationEmail deactivateAt={when} monitorCount={3} />,
  ],
  "monitor-paused": [<MonitorPausedEmail />],
  "ownership-transferred": (["new", "former"] as const).map((recipient) => (
    <OwnershipTransferredEmail
      workspaceName="Acme"
      newOwner="new@example.com"
      formerOwner="old@example.com"
      recipient={recipient}
    />
  )),
  "page-subscription": ["en", "pt"].map((locale) => (
    <PageSubscriptionEmail page="Acme" link={link} locale={locale} />
  )),
  "page-update": ["en", "pt"].flatMap((locale) =>
    (["monitoring", "resolved", "maintenance"] as const).map((status) => (
      <PageUpdateEmail {...update} status={status} locale={locale} />
    )),
  ),
  "plan-downgraded": [<PlanDowngradedEmail {...billing} previousPlan="team" />],
  "plan-ending-soon": [<PlanEndingSoonEmail {...billing} endsAt={when} />],
  "plan-restored": [
    <PlanRestoredEmail
      workspaceSlug="acme"
      plan="team"
      monitorsResumed={2}
      customDomains={[]}
      sso={false}
      leftToDo={[]}
    />,
  ],
  "plan-trimmed": [<PlanTrimmedEmail {...billing} previousPlan="team" />],
  "private-location-alert": (["error", "recovered"] as const).map((status) => (
    <PrivateLocationAlertEmail
      locationName="office"
      status={status}
      lastSeenAt="2026-09-18T12:37:00Z"
    />
  )),
  "slack-feedback": [<SlackFeedbackEmail />],
  "status-page-magic-link": [
    <StatusPageMagicLinkEmail page="Acme" link={link} />,
  ],
  "team-invitation": [
    <TeamInvitationEmail invitedBy="sam@example.com" token="t" />,
  ],
  "team-invite-reminder": [<TeamInviteReminderEmail />],
  "trial-ending": [true, false].map((hasPaymentMethod) => (
    <TrialEndingEmail {...billing} hasPaymentMethod={hasPaymentMethod} />
  )),
  "webhook-endpoint-disabled": (["gone", "failing"] as const).map((reason) => (
    <WebhookEndpointDisabledEmail
      endpointHost="hooks.example.com"
      reason={reason}
      disabledAt="2026-09-18T12:37:00Z"
    />
  )),
  welcome: [<WelcomeEmail />],
};

describe("no upstream contact in an e-mail", () => {
  test("every template is covered", () => {
    const files = readdirSync(join(import.meta.dirname, "../emails"))
      .filter((file) => file.endsWith(".tsx"))
      .map((file) => file.replace(".tsx", ""));
    expect(Object.keys(templates).sort()).toEqual(files.sort());
  });

  test.each(Object.entries(templates))("%s", async (_name, elements) => {
    for (const element of elements) {
      const html = await render(element);
      expect(html).not.toMatch(UPSTREAM);
    }
  });
});

describe("no upstream contact in any field of a send", () => {
  const sent: unknown[] = [];
  const record = (payload: unknown) => {
    sent.push(...(Array.isArray(payload) ? payload : [payload]));
    return Promise.resolve({
      data: { id: "1" },
      error: null,
      headers: null,
    }) as never;
  };

  beforeAll(() => {
    vi.spyOn(delivery, "enabled").mockImplementation(() => true);
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(resend.emails, "send").mockImplementation(record);
    vi.spyOn(resend.batch, "send").mockImplementation(record);
  });

  afterAll(() => {
    vi.restoreAllMocks();
  });

  test("from, reply-to, subject and body", async () => {
    const client = new EmailClient({ apiKey: "re_test_123" });
    vi.spyOn(client.client.emails, "send").mockImplementation(record);
    vi.spyOn(client.client.batch, "send").mockImplementation(record);
    const to = "someone@example.com";
    const eventId = "evt_1";
    const subscribers = [{ email: to, token: "t" }];

    await client.sendFollowUp({ to });
    await client.sendFollowUpBatched({ to: [to] });
    await client.sendSlackFeedback({ to });
    await client.sendSlackFeedbackBatched({ to: [to] });
    for (const locale of ["en", "pt"]) {
      await client.sendPageSubscription({
        to,
        token: "t",
        page: "Acme",
        pageSlug: "acme",
        link,
        locale,
      });
      await client.sendPageUpdate({
        ...update,
        locale,
        pageSlug: "acme",
        subscribers,
      });
      await client.sendPageUpdateBatch({
        ...update,
        locale,
        pageSlug: "acme",
        subscribers,
        idempotencyKey: "k",
      });
    }
    await client.sendTeamInvitation({ to, token: "t", invitedBy: "Sam" });
    await client.sendMonitorAlert({ to, type: "alert", monitorId: 1 });
    await client.sendStatusPageMagicLink({ to, page: "Acme", link });
    await client.sendDashboardMagicLink({ to, link });
    await client.sendPrivateLocationAlert({
      to: [to],
      locationName: "office",
      status: "error",
      lastSeenAt: when,
    });
    await client.sendWebhookEndpointDisabled({
      to: [to],
      endpointHost: "hooks.example.com",
      reason: "gone",
      disabledAt: when,
    });

    const workspaceName = "Acme";
    await emails.sendPlanDowngraded({
      ...billing,
      previousPlan: "team",
      to: [to],
      eventId,
    });
    await emails.sendPlanRestored({
      workspaceSlug: "acme",
      plan: "team",
      monitorsResumed: 1,
      customDomains: [],
      sso: false,
      leftToDo: [],
      to: [to],
      eventId,
    });
    await emails.sendPlanTrimmed({
      workspaceSlug: "acme",
      previousPlan: "team",
      loss,
      to: [to],
      idempotencyKey: "k",
    });
    await emails.sendMemberRemoved({
      to: [to],
      workspaceName,
      reason: "manual",
      owners: [],
    });
    await emails.sendOwnershipTransferred({
      idempotencyKey: "k",
      workspaceName,
      newOwner: "new@example.com",
      formerOwner: "old@example.com",
      to: { new: to, former: to },
    });
    await emails.sendMemberAccessEnding({
      to: [to],
      eventId,
      workspaceName,
      plan: "team",
      endsAt: when,
      reason: "cancellation",
      owners: [],
    });
    await emails.sendCancellationScheduled({
      to: [to],
      eventId,
      plan: "team",
      endsAt: when,
      trimAt: later,
      loss,
    });
    await emails.schedulePlanEndingSoon({
      ...billing,
      endsAt: when,
      to: [to],
      eventId,
      now: new Date("2026-09-01T00:00:00Z"),
    });
    await emails.sendTrialEnding({
      ...billing,
      hasPaymentMethod: false,
      to: [to],
      eventId,
    });
    await emails.sendIncidentCommander({
      to,
      incidentTitle: "Checkout is failing",
      severity: "critical",
      workspaceName,
      assignedBy: "Sam",
      url: "https://app.example.com/incidents/1",
    });

    // one per call above, two for the ownership transfer
    expect(sent).toHaveLength(27);
    for (const payload of sent) {
      const { react, ...fields } = payload as { react?: React.JSX.Element };
      const envelope = JSON.stringify(fields);
      expect(envelope).not.toMatch(UPSTREAM);
      expect(envelope).not.toContain("undefined");
      if (!react) continue;
      const html = await render(react);
      expect(html).not.toMatch(UPSTREAM);
      expect(html).not.toContain("undefined");
    }
  });
});
