import * as billing from "./billing";
import * as incident from "./incident";
import { unlessUnconfigured } from "./settings";

export { default as FeedbackEmail } from "../emails/feedback";
export { default as FollowUpEmail } from "../emails/followup";
export { default as SlackFeedbackEmail } from "../emails/slack-feedback";
export { default as PageSubscriptionEmail } from "../emails/page-subscription";
export { default as TeamInviteReminderEmail } from "../emails/team-invite-reminder";
export { default as WelcomeEmail } from "../emails/welcome";
export { default as TeamInvitationEmail } from "../emails/team-invitation";
export { default as MonitorPausedEmail } from "../emails/monitor-paused";
export { default as MonitorDeactivationEmail } from "../emails/monitor-deactivation";
export { default as PrivateLocationAlertEmail } from "../emails/private-location-alert";
export { default as WebhookEndpointDisabledEmail } from "../emails/webhook-endpoint-disabled";
export { default as StatusPageMagicLinkEmail } from "../emails/status-page-magic-link";
export { default as DashboardMagicLinkEmail } from "../emails/dashboard-magic-link";

export { monitorDeactivationEmail, monitorPausedEmail } from "./render";
export { pageSubscriptionSubject } from "../emails/_components/copy";
export { emailLanguage } from "../emails/_components/language";
export { personalFrom, replyTo, statusPageFrom } from "./sender";
export {
  oneClickUnsubscribeHeaders,
  statusPageUrl,
  unlessUnconfigured,
} from "./settings";
export {
  cancelScheduledEmail,
  sendEmail,
  sendEmailHtml,
  sendBatchEmailHtml,
} from "./send";
export {
  billingRecipients,
  // Not wrapped below: this e-mail is all its webhook does, so a missing
  // setting fails the webhook and Stripe delivers the event again.
  sendTrialEnding,
  stripeIdempotencyKey,
} from "./billing";

// The notices other packages send: a missing setting is logged, and the
// mutation or webhook that wanted to tell somebody goes on.
export const schedulePlanEndingSoon = unlessUnconfigured(
  billing.schedulePlanEndingSoon,
);
export const sendCancellationScheduled = unlessUnconfigured(
  billing.sendCancellationScheduled,
);
export const sendMemberAccessEnding = unlessUnconfigured(
  billing.sendMemberAccessEnding,
);
export const sendMemberRemoved = unlessUnconfigured(billing.sendMemberRemoved);
export const sendOwnershipTransferred = unlessUnconfigured(
  billing.sendOwnershipTransferred,
);
export const sendPlanDowngraded = unlessUnconfigured(
  billing.sendPlanDowngraded,
);
export const sendPlanRestored = unlessUnconfigured(billing.sendPlanRestored);
export const sendPlanTrimmed = unlessUnconfigured(billing.sendPlanTrimmed);
export const sendIncidentCommander = unlessUnconfigured(
  incident.sendIncidentCommander,
);

export { EmailClient } from "./client";
export type { PageUpdateBatchResult } from "./client";
