/** @jsxRuntime automatic @jsxImportSource react */

import IncidentCommanderEmail, {
  type IncidentCommanderProps,
  incidentCommanderSubject,
} from "../emails/incident-commander";
import { sendEmail } from "./send";
import { alertsFrom, replyTo } from "./sender";
import { dashboardUrl } from "./settings";

export async function sendIncidentCommander(
  req: IncidentCommanderProps & { to: string; idempotencyKey?: string },
) {
  const { to, idempotencyKey, ...props } = req;
  // `url` was built by the caller, which has a fallback of its own for the
  // dashboard's address: without the setting that link is not ours.
  dashboardUrl();
  return sendEmail(
    {
      from: alertsFrom(),
      reply_to: replyTo(),
      to: [to],
      subject: incidentCommanderSubject(props),
      react: <IncidentCommanderEmail {...props} />,
    },
    { idempotencyKey },
  );
}
