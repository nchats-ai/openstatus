/** @jsxRuntime automatic @jsxImportSource react */

import { statusLabel } from "@openstatus/utils";
import { type Duration, Effect, Schedule } from "effect";
import { render } from "react-email";
import { Resend } from "resend";

import {
  pageSubscriptionSubject,
  subscriberCopy,
} from "../emails/_components/copy";
import { emailLanguage } from "../emails/_components/language";
import DashboardMagicLinkEmail from "../emails/dashboard-magic-link";
import type { DashboardMagicLinkProps } from "../emails/dashboard-magic-link";
import FollowUpEmail from "../emails/followup";
import MonitorAlertEmail, {
  monitorAlertSubject,
} from "../emails/monitor-alert";
import type { MonitorAlertProps } from "../emails/monitor-alert";
import PageSubscriptionEmail from "../emails/page-subscription";
import type { PageSubscriptionProps } from "../emails/page-subscription";
import PageUpdateEmail from "../emails/page-update";
import type { PageUpdateProps } from "../emails/page-update";
import PrivateLocationAlertEmail, {
  privateLocationAlertSubject,
} from "../emails/private-location-alert";
import type { PrivateLocationAlertProps } from "../emails/private-location-alert";
import SlackFeedbackEmail from "../emails/slack-feedback";
import StatusPageMagicLinkEmail from "../emails/status-page-magic-link";
import type { StatusPageMagicLinkProps } from "../emails/status-page-magic-link";
import TeamInvitationEmail from "../emails/team-invitation";
import type { TeamInvitationProps } from "../emails/team-invitation";
import WebhookEndpointDisabledEmail, {
  webhookEndpointDisabledSubject,
} from "../emails/webhook-endpoint-disabled";
import type { WebhookEndpointDisabledProps } from "../emails/webhook-endpoint-disabled";
import { env } from "./env";
import { isRefusal, isStillInProgress, sendErrorText } from "./send-error";
import {
  accountFrom,
  alertsFrom,
  personalFrom,
  replyTo,
  statusPageFrom,
} from "./sender";
import {
  EmailSettingError,
  assertEmailSettings,
  logEmailSettingError,
  oneClickUnsubscribeHeaders,
  statusPageUrl,
} from "./settings";

export function pageUpdateSubject(req: {
  status: PageUpdateProps["status"];
  reportTitle: string;
  locale?: string;
}): string {
  const language = emailLanguage(req.locale);
  const copy = subscriberCopy[language].update;
  if (req.status === "resolved") return copy.resolvedSubject(req.reportTitle);
  if (req.status === "maintenance") {
    const label =
      language === "en"
        ? statusLabel("maintenance")
        : copy.componentLabel.maintenance;
    return `${label}: ${req.reportTitle}`;
  }
  return req.reportTitle;
}

// What an update to subscribers needs. It is checked before the send, because
// the SDK would report a template's error without naming the setting.
function subscriberUpdateUrl(req: {
  pageSlug: string;
  customDomain?: string | null;
}) {
  assertEmailSettings([
    "EMAIL_SUBSCRIBERS_ADDRESS",
    "EMAIL_FOOTER_NAME",
    "EMAIL_FOOTER_ADDRESS",
    "EMAIL_SUPPORT_ADDRESS",
  ]);
  return statusPageUrl(req);
}

// Deterministic Resend rejections: retrying the identical request can never
// succeed (e.g. 409 invalid_idempotent_request when a key is reused with a
// different body), it only burns the backoff and re-logs the error.
const NON_RETRYABLE_RESEND_ERRORS = new Set<string>([
  "invalid_idempotent_request",
  "invalid_idempotency_key",
  "validation_error",
]);

function isRetryableSendError(error: { name: string }): boolean {
  return !NON_RETRYABLE_RESEND_ERRORS.has(error.name);
}

/** Outcome of `sendPageUpdateBatch`; `code` is Resend's error name or a local code (`too_many_recipients`, `request_failed`, `missing_setting`). */
export type PageUpdateBatchResult =
  | { ok: true }
  | { ok: false; code: string; retryable: boolean };

/**
 * What came of one send. `refused`: the service turned the e-mail down or was
 * never asked, so it was not sent. `lost`: no answer says so, and it may have
 * been.
 */
export type SendOutcome = "sent" | "refused" | "lost";

// split an array into chunks of a given size.
function chunk<T>(array: T[], size: number): T[][] {
  const result: T[][] = [];
  for (let i = 0; i < array.length; i += size) {
    result.push(array.slice(i, i + size));
  }
  return result;
}

export class EmailClient {
  public readonly client: Resend;
  // Base delay for the per-batch send retry. Overridable so tests can run the
  // retry path without the real ~1s exponential sleep.
  private readonly retryBackoff: Duration.Input;

  constructor(opts: { apiKey: string; retryBackoff?: Duration.Input }) {
    this.client = new Resend(opts.apiKey);
    this.retryBackoff = opts.retryBackoff ?? "1000 millis";
  }

  public async sendFollowUp(req: { to: string }) {
    if (env.NODE_ENV === "development") {
      console.log(`Sending follow up email to ${req.to}`);
      return;
    }

    try {
      const html = await render(<FollowUpEmail />);
      const result = await this.client.emails.send({
        from: personalFrom(),
        replyTo: replyTo(),
        subject: "How's it going with openstatus?",
        to: req.to,
        html,
      });

      if (!result.error) {
        console.log("Sent follow up email");
        return;
      }

      throw result.error;
    } catch (err) {
      console.error(`Error sending follow up email: ${sendErrorText(err)}`);
    }
  }

  public async sendFollowUpBatched(req: { to: string[] }) {
    if (env.NODE_ENV === "development") {
      console.log(`Sending follow up emails to ${req.to.join(", ")}`);
      return;
    }

    const html = await render(<FollowUpEmail />);
    const result = await this.client.batch.send(
      req.to.map((subscriber) => ({
        from: personalFrom(),
        subject: "How's it going with openstatus?",
        to: subscriber,
        html,
      })),
    );

    if (result.error) {
      //  We only throw the error if we are rate limited
      if (result.error?.name === "rate_limit_exceeded") {
        throw result.error;
      }
      //  Otherwise let's log the error and continue
      console.error(
        `Error sending follow up email to ${req.to.length} recipients: ${sendErrorText(result.error)}`,
      );
      return;
    }

    console.log(`Sent follow up emails to ${req.to.length} recipients`);
  }

  public async sendSlackFeedback(req: { to: string }) {
    if (env.NODE_ENV === "development") {
      console.log(`Sending slack feedback email to ${req.to}`);
      return;
    }

    try {
      const html = await render(<SlackFeedbackEmail />);
      const result = await this.client.emails.send({
        from: personalFrom(),
        replyTo: replyTo(),
        subject: "How's the Slack app working for you?",
        to: req.to,
        html,
      });

      if (!result.error) {
        console.log("Sent slack feedback email");
        return;
      }

      throw result.error;
    } catch (err) {
      console.error(
        `Error sending slack feedback email: ${sendErrorText(err)}`,
      );
    }
  }

  public async sendSlackFeedbackBatched(req: { to: string[] }) {
    if (env.NODE_ENV === "development") {
      console.log(`Sending slack feedback emails to ${req.to.join(", ")}`);
      return;
    }

    const html = await render(<SlackFeedbackEmail />);
    const result = await this.client.batch.send(
      req.to.map((subscriber) => ({
        from: personalFrom(),
        subject: "How's the Slack app working for you?",
        to: subscriber,
        html,
      })),
    );

    if (result.error) {
      if (result.error?.name === "rate_limit_exceeded") {
        throw result.error;
      }
      console.error(
        `Error sending slack feedback email to ${req.to.length} recipients: ${sendErrorText(result.error)}`,
      );
      return;
    }

    console.log(`Sent slack feedback emails to ${req.to.length} recipients`);
  }

  public async sendPageUpdate(
    req: Omit<
      PageUpdateProps,
      "unsubscribeUrl" | "manageUrl" | "statusPageUrl"
    > & {
      subscribers: Array<{ email: string; token: string }>;
      pageSlug: string;
      customDomain?: string | null;
      // Base key for Resend idempotency. The per-batch retry below would
      // otherwise re-send the whole chunk if a request succeeds server-side
      // but the response is lost. Must be stable across retries.
      idempotencyKey?: string;
    },
  ) {
    if (env.NODE_ENV === "development") {
      console.log(
        `Sending page update emails to ${req.subscribers
          .map((s) => s.email)
          .join(", ")}`,
      );
      return;
    }

    let statusPageBaseUrl: string;
    try {
      statusPageBaseUrl = subscriberUpdateUrl(req);
    } catch (error) {
      logEmailSettingError(error);
      return;
    }

    const chunks = chunk(req.subscribers, 100);
    for (let i = 0; i < chunks.length; i++) {
      const recipients = chunks[i];
      // suffix the chunk index so a multi-batch send doesn't collide its
      // own chunks on a single shared key
      const batchKey = req.idempotencyKey
        ? `${req.idempotencyKey}:${i}`
        : undefined;
      const sendEmail = Effect.tryPromise({
        try: () =>
          this.client.batch.send(
            recipients.map((subscriber) => {
              const unsubscribeUrl = `${statusPageBaseUrl}/unsubscribe/${subscriber.token}`;
              const manageUrl = `${statusPageBaseUrl}/manage/${subscriber.token}`;
              return {
                from: statusPageFrom(req.pageTitle),
                subject: pageUpdateSubject(req),
                to: subscriber.email,
                headers: oneClickUnsubscribeHeaders(req, subscriber.token),
                react: (
                  <PageUpdateEmail
                    {...req}
                    statusPageUrl={statusPageBaseUrl}
                    unsubscribeUrl={unsubscribeUrl}
                    manageUrl={manageUrl}
                  />
                ),
              };
            }),
            batchKey ? { idempotencyKey: batchKey } : undefined,
          ),
        catch: (cause) =>
          cause instanceof Error ? cause : new Error(String(cause)),
      }).pipe(
        Effect.andThen((result) =>
          result.error ? Effect.fail(result.error) : Effect.succeed(result),
        ),
        Effect.retry({
          times: 3,
          schedule: Schedule.exponential(this.retryBackoff),
          while: isRetryableSendError,
        }),
      );
      await Effect.runPromise(sendEmail).catch((error) =>
        console.error(
          `Error sending page update batch to ${recipients.length} recipients`,
          sendErrorText(error),
        ),
      );
    }

    console.log(
      `Sent page update email to ${req.subscribers.length} subscribers`,
    );
  }

  /**
   * No chunking (the claim is the chunk) and no in-process retry (the outbox row
   * is the retry). Never throws; `code` never quotes a recipient.
   */
  public async sendPageUpdateBatch(
    req: Omit<
      PageUpdateProps,
      "unsubscribeUrl" | "manageUrl" | "statusPageUrl"
    > & {
      subscribers: Array<{ email: string; token: string }>;
      pageSlug: string;
      customDomain?: string | null;
      /** Must be stable across retries of the same recipients. */
      idempotencyKey: string;
      /** Aborts the request; it then reads as a retryable failure. */
      signal?: AbortSignal;
    },
  ): Promise<PageUpdateBatchResult> {
    if (req.subscribers.length === 0) return { ok: true };
    if (req.subscribers.length > 100) {
      return {
        ok: false,
        code: "too_many_recipients",
        retryable: false,
      };
    }

    if (env.NODE_ENV === "development") {
      console.log(
        `Sending page update emails to ${req.subscribers.length} subscribers`,
      );
      return { ok: true };
    }

    let statusPageBaseUrl: string;
    try {
      statusPageBaseUrl = subscriberUpdateUrl(req);
    } catch (error) {
      logEmailSettingError(error);
      // retryable: the same update goes out once the setting is there
      return { ok: false, code: "missing_setting", retryable: true };
    }
    const { subscribers, idempotencyKey, signal, ...props } = req;

    try {
      const result = await this.client.batch.send(
        subscribers.map((subscriber) => ({
          from: statusPageFrom(req.pageTitle),
          subject: pageUpdateSubject(req),
          to: subscriber.email,
          headers: oneClickUnsubscribeHeaders(req, subscriber.token),
          react: (
            <PageUpdateEmail
              {...props}
              statusPageUrl={statusPageBaseUrl}
              unsubscribeUrl={`${statusPageBaseUrl}/unsubscribe/${subscriber.token}`}
              manageUrl={`${statusPageBaseUrl}/manage/${subscriber.token}`}
            />
          ),
        })),
        { idempotencyKey, signal },
      );
      if (result.error) {
        return {
          ok: false,
          code: result.error.name,
          retryable: isRetryableSendError(result.error),
        };
      }
      return { ok: true };
    } catch {
      // A network failure or an SDK throw; the request may not have arrived.
      return { ok: false, code: "request_failed", retryable: true };
    }
  }

  public async sendTeamInvitation(req: TeamInvitationProps & { to: string }) {
    if (env.NODE_ENV === "development") {
      const inviteUrl = `${req.baseUrl ?? "http://localhost:3000/invite"}?token=${req.token}`;
      console.log(`Sending team invitation email to ${req.to}`);
      console.log(`>>> Team Invitation Link: ${inviteUrl}`);
      return;
    }

    try {
      const html = await render(<TeamInvitationEmail {...req} />);
      const result = await this.client.emails.send({
        from: accountFrom(),
        replyTo: replyTo(),
        subject: req.workspaceName
          ? `${req.invitedBy} invited you to join ${req.workspaceName} on openstatus`
          : `${req.invitedBy} invited you to join openstatus`,
        to: req.to,
        html,
      });

      if (!result.error) {
        console.log("Sent team invitation email");
        return;
      }

      throw result.error;
    } catch (err) {
      console.error("Error sending team invitation email", sendErrorText(err));
    }
  }

  public async sendMonitorAlert(req: MonitorAlertProps & { to: string }) {
    if (env.NODE_ENV === "development") {
      console.log(`Sending monitor alert email to ${req.to}`);
      return;
    }

    try {
      const { to: _to, ...props } = req;
      const html = await render(<MonitorAlertEmail {...props} />);
      const result = await this.client.emails.send({
        from: alertsFrom(),
        replyTo: replyTo(),
        subject: monitorAlertSubject(props),
        to: req.to,
        html,
      });

      if (!result.error) {
        console.log("Sent monitor alert email");
        return;
      }

      throw result.error;
    } catch (err) {
      console.error("Error sending monitor alert", sendErrorText(err));
      throw err;
    }
  }

  /**
   * The reason of a send that failed is logged. Rejects only for a missing
   * e-mail setting. A keyed message whose answer was lost is sent once more,
   * which the provider drops if it has the first. That try taken, or still in
   * progress, counts as sent; anything else leaves the answer lost.
   */
  public async sendPageSubscription(
    req: PageSubscriptionProps & {
      to: string;
      token: string;
      pageSlug: string;
      customDomain?: string | null;
      /** Keys the message, so the provider drops a repeat of it. */
      idempotencyKey?: (message: object) => string;
    },
  ): Promise<SendOutcome> {
    if (env.NODE_ENV === "development") {
      console.log(`Sending page subscription email to ${req.to}`);
      return "sent";
    }

    try {
      const html = await render(<PageSubscriptionEmail {...req} />);
      const message = {
        from: statusPageFrom(req.page),
        subject: pageSubscriptionSubject(req.page, emailLanguage(req.locale)),
        to: req.to,
        headers: oneClickUnsubscribeHeaders(req, req.token),
        html,
      };
      if (!req.idempotencyKey) {
        return this.outcomeOf(() => this.client.emails.send(message));
      }

      const options = { idempotencyKey: req.idempotencyKey(message) };
      const send = () => this.client.emails.send(message, options);
      const first = await this.outcomeOf(send);
      if (first !== "lost") return first;
      // a no to the second try does not say what came of the first
      const second = await this.outcomeOf(send, true);
      return second === "refused" ? "lost" : second;
    } catch (err) {
      if (err instanceof EmailSettingError) throw err;
      console.error("Error sending page subscription", sendErrorText(err));
      return "refused";
    }
  }

  /** What one try at a page subscription says. */
  private async outcomeOf(
    send: () => Promise<{ error: unknown }>,
    isSecondTry = false,
  ): Promise<SendOutcome> {
    const { error } = await send().catch((error: unknown) => ({ error }));
    if (!error) {
      console.log("Sent page subscription email");
      return "sent";
    }

    console.error("Error sending page subscription", sendErrorText(error));
    // our own first try is what the service is busy with, so it has the message
    if (isSecondTry && isStillInProgress(error)) return "sent";
    return isRefusal(error) ? "refused" : "lost";
  }

  public async sendStatusPageMagicLink(
    req: StatusPageMagicLinkProps & { to: string },
  ) {
    if (env.NODE_ENV === "development") {
      console.log(`Sending status page magic link email to ${req.to}`);
      console.log(`>>> Magic Link: ${req.link}`);
      return;
    }

    try {
      const html = await render(<StatusPageMagicLinkEmail {...req} />);
      const result = await this.client.emails.send({
        from: statusPageFrom(req.page),
        subject: `Authenticate to ${req.page}`,
        to: req.to,
        html,
      });

      if (!result.error) {
        console.log("Sent status page magic link email");
        return;
      }

      throw result.error;
    } catch (err) {
      console.error("Error sending status page magic link", sendErrorText(err));
    }
  }

  /** Throws on a Resend failure so the login form can say the email did not go out. */
  public async sendDashboardMagicLink(
    req: DashboardMagicLinkProps & { to: string },
  ) {
    if (env.NODE_ENV === "development") {
      console.log(`Sending dashboard magic link email to ${req.to}`);
      console.log(`>>> Magic Link: ${req.link}`);
      return;
    }

    const html = await render(<DashboardMagicLinkEmail link={req.link} />);
    const result = await this.client.emails.send({
      from: accountFrom(),
      subject: "Sign in to openstatus",
      to: req.to,
      html,
    });

    if (result.error) {
      console.error(
        "Error sending dashboard magic link",
        sendErrorText(result.error),
      );
      throw result.error;
    }
    console.log("Sent dashboard magic link email");
  }

  public async sendPrivateLocationAlert(
    req: Omit<PrivateLocationAlertProps, "lastSeenAt"> & {
      to: string[];
      lastSeenAt: Date;
    },
  ) {
    if (req.to.length === 0) return;

    const subject = privateLocationAlertSubject(req);

    if (env.NODE_ENV === "development") {
      console.log(
        `Sending private location ${req.status} email to ${req.to.join(", ")}`,
      );
      return;
    }

    try {
      const html = await render(
        <PrivateLocationAlertEmail
          locationName={req.locationName}
          status={req.status}
          lastSeenAt={req.lastSeenAt.toISOString()}
          monitorCount={req.monitorCount}
        />,
      );
      for (const recipients of chunk(req.to, 100)) {
        const result = await this.client.batch.send(
          recipients.map((to) => ({
            from: alertsFrom(),
            replyTo: replyTo(),
            subject,
            to,
            html,
          })),
        );

        if (result.error) {
          if (result.error?.name === "rate_limit_exceeded") {
            throw result.error;
          }
          console.error(
            `Error sending private location alert to ${req.to.length} recipients: ${sendErrorText(result.error)}`,
          );
          return;
        }
      }

      console.log(
        `Sent private location ${req.status} email to ${req.to.length} recipients`,
      );
    } catch (err) {
      console.error(
        `Error sending private location alert to ${req.to.length} recipients: ${sendErrorText(err)}`,
      );
    }
  }

  /** Throws on any failure: the caller decides whether a missed notice matters. */
  public async sendWebhookEndpointDisabled(
    req: Omit<WebhookEndpointDisabledProps, "disabledAt"> & {
      to: string[];
      disabledAt: Date;
    },
  ) {
    if (req.to.length === 0) return;

    const subject = webhookEndpointDisabledSubject(req);

    if (env.NODE_ENV === "development") {
      console.log(
        `Sending webhook endpoint disabled email to ${req.to.join(", ")}`,
      );
      return;
    }

    const html = await render(
      <WebhookEndpointDisabledEmail
        endpointHost={req.endpointHost}
        description={req.description}
        reason={req.reason}
        disabledAt={req.disabledAt.toISOString()}
      />,
    );
    for (const recipients of chunk(req.to, 100)) {
      const result = await this.client.batch.send(
        recipients.map((to) => ({
          from: alertsFrom(),
          replyTo: replyTo(),
          subject,
          to,
          html,
        })),
      );
      if (result.error) throw result.error;
    }

    console.log(
      `Sent webhook endpoint disabled email to ${req.to.length} recipients`,
    );
  }
}
