"use client";

import type { RouterOutputs } from "@openstatus/api";
import { Dialog, DialogTrigger } from "@openstatus/ui/components/ui/dialog";
import { Tabs, TabsContent } from "@openstatus/ui/components/ui/tabs";
import { useCookieState } from "@openstatus/ui/hooks/use-cookie-state";
import { useMutation } from "@tanstack/react-query";
import { useExtracted } from "next-intl";
import { useParams } from "next/navigation";
import { useState } from "react";

import {
  BoardButton,
  BoardTextButton,
} from "@/components/content/board/button";
import { BoardCopyValue } from "@/components/content/board/copy-button";
import {
  BoardDialog,
  BoardTabs,
  DialogDone,
} from "@/components/content/board/dialog";
import {
  CopyCode,
  CopyField,
  FormColumn,
  FormText,
} from "@/components/content/board/form-parts";
import { FormSubscribeEmail } from "@/components/forms/form-subscribe-email";
import { getBaseUrl } from "@/lib/base-url";
import { createProtectedCookieKey } from "@/lib/protected";
import { useTRPC } from "@/lib/trpc/client";

type Page = NonNullable<RouterOutputs["statusPage"]["get"]>;

export type UpdatesTab = "email" | "feed" | "slack";

/** The dialog's tabs for what the page offers; e-mail only while it is open. */
export function updatesTabs(page: Page | null | undefined): UpdatesTab[] {
  const types = page?.statusUpdateTypes ?? [];
  const tabs: UpdatesTab[] = [];
  if (types.includes("email")) tabs.push("email");
  if (types.includes("rss") || types.includes("json")) tabs.push("feed");
  if (types.includes("slack-feed")) tabs.push("slack");
  return tabs;
}

/** Whether a visitor can subscribe by e-mail now. */
export function takesEmailSignups(page: Page | null | undefined) {
  return updatesTabs(page).includes("email");
}

/**
 * The subscribe dialog and the button that opens it. Renders nothing when the
 * page offers no channel.
 */
export function StatusUpdates({
  page,
  defaultTab,
  trigger,
  open,
  onOpenChange,
}: {
  page?: Page | null;
  /** The tab it opens on, when the page offers it; else the first. */
  defaultTab?: UpdatesTab;
  /** An element of the caller's to open it with, in place of the button. */
  trigger?: React.ReactElement;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const t = useExtracted();
  // kept here: the dialog's content is gone while it is closed
  const [email, setEmail] = useState("");
  const tabs = updatesTabs(page);
  if (tabs.length === 0) return null;

  const labels: Record<UpdatesTab, string> = {
    email: t("E-mail"),
    feed: t("Feed"),
    slack: t("Slack"),
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        {trigger ?? (
          <BoardButton variant="primary" icon="notifications">
            {t("Get updates")}
          </BoardButton>
        )}
      </DialogTrigger>
      <BoardDialog
        title={t("Get updates")}
        closeLabel={t("Close")}
        onOpenAutoFocus={focusOnOpen}
      >
        <Tabs
          defaultValue={
            defaultTab && tabs.includes(defaultTab) ? defaultTab : tabs[0]
          }
        >
          <BoardTabs
            tabs={tabs.map((tab) => ({ value: tab, label: labels[tab] }))}
          />
          {/* every panel holds controls, so none takes the focus itself */}
          <TabsContent value="email" tabIndex={-1}>
            <EmailTab page={page} email={email} onEmailChange={setEmail} />
          </TabsContent>
          <TabsContent value="feed" tabIndex={-1}>
            <FeedTab page={page} />
          </TabsContent>
          <TabsContent value="slack" tabIndex={-1}>
            <SlackTab page={page} />
          </TabsContent>
        </Tabs>
      </BoardDialog>
    </Dialog>
  );
}

/**
 * What takes the focus as the dialog opens: its e-mail field, or its title on a
 * touch screen, where a focused field raises the keyboard over the sheet.
 */
export function openingFocus<T>(
  dialog: { querySelector(selector: string): T | null },
  touch: boolean,
): T | null {
  const field = dialog.querySelector('input[type="email"]');
  return field && touch ? dialog.querySelector("h2") : field;
}

function focusOnOpen(event: Event) {
  const dialog = event.currentTarget;
  if (!(dialog instanceof HTMLElement)) return;
  const touch = window.matchMedia("(pointer: coarse)").matches;
  const target = openingFocus(dialog, touch);
  // a dialog that opens on another tab keeps the primitive's own choice
  if (!(target instanceof HTMLElement)) return;
  event.preventDefault();
  target.focus();
}

function EmailTab({
  page,
  email,
  onEmailChange,
}: {
  page?: Page | null;
  email: string;
  onEmailChange: (email: string) => void;
}) {
  const t = useExtracted();
  const trpc = useTRPC();
  const { domain } = useParams<{ domain: string }>();
  const subscribe = useMutation(trpc.statusPage.subscribe.mutationOptions({}));
  const [sentTo, setSentTo] = useState<string>();
  const [again, setAgain] = useState(false);

  if (sentTo) {
    return (
      <DialogDone
        title={t("Check your e-mail")}
        text={t(
          "If this address is not subscribed yet, we sent a confirmation link to {email}. The subscription only counts after you open that link and confirm. The e-mail says how long it works.",
          { email: sentTo },
        )}
      >
        <BoardTextButton
          onClick={() => {
            setSentTo(undefined);
            setAgain(true);
          }}
        >
          {t("Use another e-mail")}
        </BoardTextButton>
      </DialogDone>
    );
  }

  return (
    <FormSubscribeEmail
      page={page}
      defaultEmail={email}
      onEmailChange={onEmailChange}
      focusEmail={again}
      onSubmit={async (values) => {
        await subscribe.mutateAsync({ slug: domain, ...values });
        onEmailChange("");
        setSentTo(values.email);
      }}
    />
  );
}

/** A feed's address; the password is the one this browser set at login. */
function useFeedUrl(page: Page | null | undefined) {
  const { domain } = useParams<{ domain: string }>();
  const [password] = useCookieState(createProtectedCookieKey(domain));
  const baseUrl = getBaseUrl({
    slug: page?.slug,
    customDomain: page?.customDomain,
  });

  return (type: "rss" | "json" | "atom") =>
    `${baseUrl}/feed/${type}${
      page?.accessType === "password" && password
        ? `?pw=${encodeURIComponent(password)}`
        : ""
    }`;
}

function FeedTab({ page }: { page?: Page | null }) {
  const t = useExtracted();
  const feedUrl = useFeedUrl(page);
  const types = page?.statusUpdateTypes ?? [];
  const feeds = [
    ...(types.includes("rss")
      ? [
          { name: "RSS", url: feedUrl("rss") },
          { name: "Atom", url: feedUrl("atom") },
        ]
      : []),
    ...(types.includes("json") ? [{ name: "JSON", url: feedUrl("json") }] : []),
  ];

  return (
    <FormColumn>
      <FormText>
        {t("Add one of these addresses to your feed reader.")}
      </FormText>
      {feeds.map((feed) => (
        <CopyField key={feed.name} label={feed.name} value={feed.url}>
          <BoardCopyValue value={feed.url} name={feed.name} />
        </CopyField>
      ))}
    </FormColumn>
  );
}

function SlackTab({ page }: { page?: Page | null }) {
  const t = useExtracted();
  const command = `/feed subscribe ${useFeedUrl(page)("rss")}`;

  return (
    <FormColumn>
      <FormText>
        {t(
          "To get the notices in Slack, add the RSS app to your workspace, then paste the text below into any channel.",
        )}
      </FormText>
      <CopyCode value={command}>
        <BoardCopyValue value={command} name="Slack" />
      </CopyCode>
    </FormColumn>
  );
}
