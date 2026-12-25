import type { ComponentProps, ReactNode } from "react";
import { cx } from "@/lib/cx";

/** Props a Field hands to its control, so label, hint, and error are wired for screen readers. */
export interface FieldControlProps {
  id: string;
  "aria-describedby"?: string;
  "aria-invalid"?: true;
}

interface FieldProps {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  children: (control: FieldControlProps) => ReactNode;
}

/**
 * Label + control + hint/error. The control is a render prop so the ids that
 * tie them together are computed once, here, instead of by every caller.
 */
export function Field({ id, label, hint, error, children }: FieldProps): ReactNode {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children({ id, "aria-describedby": describedBy, "aria-invalid": error ? true : undefined })}
      {hint && (
        <p id={hintId} className="text-sm text-fg-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-sm font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

export const controlClasses = cx(
  "min-h-11 w-full rounded-md border border-border-strong bg-surface px-3 text-base text-fg",
  "placeholder:text-fg-muted aria-invalid:border-danger",
);

/** A text box that looks like the app's other controls. A `Field` gives it its label and hint. */
export function Input({ className, ...props }: ComponentProps<"input">): ReactNode {
  return <input className={cx(controlClasses, className)} {...props} />;
}

/**
 * A tick box on a bordered row of its own, with what it turns on and, under that, what it means. The row is its label,
 * so all of it takes the tap. An unticked box sends nothing.
 */
export function Checkbox({
  label,
  hint,
  ...props
}: { label: string; hint: string } & Omit<ComponentProps<"input">, "type" | "className">): ReactNode {
  return (
    <label className="flex items-start gap-3 rounded-md border border-border p-3">
      <input type="checkbox" className="mt-1 size-5 accent-[var(--color-accent)]" {...props} />
      <span>
        <span className="block font-medium">{label}</span>
        <span className="block text-sm text-fg-muted">{hint}</span>
      </span>
    </label>
  );
}
