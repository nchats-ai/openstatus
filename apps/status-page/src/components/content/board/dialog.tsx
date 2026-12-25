import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@openstatus/ui/components/ui/alert-dialog";
import {
  DialogClose,
  DialogContent,
  DialogTitle,
} from "@openstatus/ui/components/ui/dialog";
import { TabsList, TabsTrigger } from "@openstatus/ui/components/ui/tabs";
import { useRef } from "react";

import { BoardIcon } from "./icons";
import { unbroken } from "./unbroken";

/** The page's dialog, a sheet from the bottom on a phone. */
export function BoardDialog({
  title,
  closeLabel,
  onOpenAutoFocus,
  children,
}: {
  title: string;
  closeLabel: string;
  onOpenAutoFocus?: (event: Event) => void;
  children: React.ReactNode;
}) {
  return (
    <DialogContent
      className="sp-dlg"
      aria-describedby={undefined}
      onOpenAutoFocus={onOpenAutoFocus}
    >
      <div className="sp-dlg-head">
        {/* can take the focus as the dialog opens */}
        <DialogTitle tabIndex={-1}>{title}</DialogTitle>
        <DialogClose className="sp-icon-btn" aria-label={closeLabel}>
          <BoardIcon name="close" />
        </DialogClose>
      </div>
      {children}
    </DialogContent>
  );
}

/**
 * The primitive focuses the pressed tab by script, which a browser takes for
 * the keyboard's focus and rings: this focuses it first, as a press. Only for
 * the press the primitive itself takes, since focus alone selects a tab.
 */
export function focusPressedTab(event: {
  button: number;
  ctrlKey: boolean;
  currentTarget: { focus(options: FocusOptions): void };
}) {
  if (event.button !== 0 || event.ctrlKey) return;
  event.currentTarget.focus({ focusVisible: false });
}

/** The page's tabs, all of one width. */
export function BoardTabs({
  label,
  tabs,
}: {
  /** What the tabs choose between, where no dialog title says it. */
  label?: string;
  tabs: { value: string; label: string }[];
}) {
  return (
    <TabsList className="sp-gseg" aria-label={label}>
      {tabs.map((tab) => (
        <TabsTrigger
          key={tab.value}
          value={tab.value}
          onMouseDown={focusPressedTab}
        >
          {tab.label}
        </TabsTrigger>
      ))}
    </TabsList>
  );
}

/** What a finished step says, in place of the form it came from. */
export function DialogDone({
  title,
  text,
  children,
}: {
  title: string;
  text: string;
  children: React.ReactNode;
}) {
  return (
    <div
      data-slot="board-dialog-done"
      className="sp-done tone-ok"
      role="status"
    >
      <span className="b-ico">
        <BoardIcon name="forward_to_inbox" />
      </span>
      <b>{title}</b>
      <p>{unbroken(text)}</p>
      {children}
    </div>
  );
}

/** Asks before an action that cannot be taken back. */
export function BoardConfirm({
  trigger,
  title,
  text,
  cancelLabel,
  actionLabel,
  onConfirm,
}: {
  trigger: React.ReactElement;
  title: string;
  text: string;
  cancelLabel: string;
  actionLabel: string;
  onConfirm: () => void;
}) {
  // the dialog takes keys until it has faded out, whatever the answer was
  const answered = useRef(false);

  return (
    <AlertDialog
      onOpenChange={(open) => {
        answered.current = !open;
      }}
    >
      <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      <AlertDialogContent className="sp-dlg">
        <AlertDialogTitle>{title}</AlertDialogTitle>
        <AlertDialogDescription>{text}</AlertDialogDescription>
        <div className="sp-row">
          <AlertDialogCancel className="sp-btn">
            {cancelLabel}
          </AlertDialogCancel>
          <AlertDialogAction
            className="sp-btn danger"
            onClick={() => {
              if (!answered.current) onConfirm();
            }}
          >
            {actionLabel}
          </AlertDialogAction>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
