"use client";

import { useCopyToClipboard } from "@openstatus/ui/hooks/use-copy-to-clipboard";
import { useExtracted } from "next-intl";

import { BoardButton } from "./button";
import { BoardIcon } from "./icons";

/**
 * Said to screen readers only; on screen the button's check says it. Always
 * rendered, since a region added with its text is not announced.
 */
function Announcement({ children }: { children: string }) {
  return (
    <span className="sr-only" role="status">
      {children}
    </span>
  );
}

/** Copies a named value, as an icon beside its field. */
export function BoardCopyValue({
  value,
  name,
}: {
  value: string;
  name: string;
}) {
  const t = useExtracted();
  const { copy, isCopied } = useCopyToClipboard();
  return (
    <>
      <button
        type="button"
        className="sp-icon-btn"
        aria-label={t("Copy {name}", { name })}
        title={t("Copy")}
        onClick={() => copy(value, {})}
      >
        <BoardIcon name={isCopied ? "check" : "content_copy"} />
      </button>
      <Announcement>{isCopied ? t("Copied") : ""}</Announcement>
    </>
  );
}

/** Copies this page's address. */
export function BoardCopyLink() {
  const t = useExtracted();
  const { copy, isCopied } = useCopyToClipboard();
  return (
    <>
      <BoardButton
        icon={isCopied ? "check" : "content_copy"}
        onClick={() => copy(window.location.href, {})}
      >
        {t("Copy link")}
      </BoardButton>
      <Announcement>
        {isCopied ? t("Link copied to clipboard") : ""}
      </Announcement>
    </>
  );
}
