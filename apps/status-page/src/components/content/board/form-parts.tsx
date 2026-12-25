import { Checkbox } from "@openstatus/ui/components/ui/checkbox";
import { useId } from "react";

import { BoardIcon } from "./icons";
import { unbroken } from "./unbroken";

export function BoardForm(
  props: Omit<React.ComponentProps<"form">, "className" | "style">,
) {
  return <form data-slot="board-form" className="sp-form" {...props} />;
}

/** The rows of a form, where there is nothing to submit. */
export function FormColumn({ children }: { children: React.ReactNode }) {
  return (
    <div data-slot="board-form-column" className="sp-form">
      {children}
    </div>
  );
}

export function FormText({ children }: { children: string }) {
  return <p data-slot="board-form-text">{unbroken(children)}</p>;
}

export function ActionRow({ children }: { children: React.ReactNode }) {
  return (
    <div data-slot="board-action-row" className="sp-row">
      {children}
    </div>
  );
}

/** A labelled input with its hint, which turns into what is wrong with it. */
export function TextField({
  label,
  hint,
  bad = false,
  ...props
}: Omit<React.ComponentProps<"input">, "className" | "style"> & {
  label: string;
  hint: string;
  bad?: boolean;
}) {
  const hintId = useId();
  return (
    <label data-slot="board-text-field" className="sp-fld">
      <span>{label}</span>
      <input
        aria-invalid={bad ? true : undefined}
        aria-describedby={hintId}
        {...props}
      />
      <small id={hintId} className={bad ? "bad" : undefined}>
        {bad ? <BoardIcon name="error" size="xs" /> : null}
        {hint}
      </small>
    </label>
  );
}

/** A value to copy, with its name. */
export function CopyField({
  label,
  value,
  children,
}: {
  label: string;
  value: string;
  /** The copy button. */
  children: React.ReactNode;
}) {
  return (
    <div data-slot="board-copy-field" className="sp-fld">
      <span>{label}</span>
      <div className="sp-copy">
        <input readOnly value={value} aria-label={label} />
        {children}
      </div>
    </div>
  );
}

/** A command to paste somewhere else. */
export function CopyCode({
  value,
  children,
}: {
  value: string;
  /** The copy button. */
  children: React.ReactNode;
}) {
  return (
    <div data-slot="board-copy-code" className="sp-copy">
      <code className="sp-code">{value}</code>
      {children}
    </div>
  );
}

export function CheckRow({
  checked,
  onCheckedChange,
  children,
}: {
  checked: boolean | "indeterminate";
  onCheckedChange: (checked: boolean) => void;
  children: React.ReactNode;
}) {
  return (
    <label data-slot="board-check-row" className="sp-check">
      <Checkbox
        checked={checked}
        onCheckedChange={(state) => onCheckedChange(state === true)}
      />
      <span>{children}</span>
    </label>
  );
}

export function CheckBoxGrid({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div
      data-slot="board-check-grid"
      className="sp-pick"
      role="group"
      aria-label={label}
    >
      {children}
    </div>
  );
}

/** A group's own row, with its members indented under it. */
export function CheckGroup({ children }: { children: React.ReactNode }) {
  return (
    <div data-slot="board-check-group" className="sp-pick-group">
      {children}
    </div>
  );
}

export function FieldError({ children }: { children: React.ReactNode }) {
  return (
    <span data-slot="board-field-error" className="sp-err-line" role="alert">
      <BoardIcon name="error" size="xs" />
      {children}
    </span>
  );
}
