import { useExtracted } from "next-intl";

/** What is asked before a subscription ends, wherever it is asked. */
export function useUnsubscribeQuestion(email: string | null | undefined) {
  const t = useExtracted();
  return {
    title: t("Unsubscribe?"),
    text: email
      ? t("You will stop getting this page's notices at {email}.", { email })
      : t("You will stop getting this page's notices."),
  };
}

/** What is said once it has ended; `invites` where the page takes sign-ups. */
export function useUnsubscribedNotice(
  email: string | null | undefined,
  invites: boolean,
) {
  const t = useExtracted();
  if (email) {
    return invites
      ? t(
          "We will send no more notices to {email}. You can subscribe again whenever you like.",
          { email },
        )
      : t("We will send no more notices to {email}.", { email });
  }
  return invites
    ? t(
        "We will send no more notices. You can subscribe again whenever you like.",
      )
    : t("We will send no more notices.");
}
