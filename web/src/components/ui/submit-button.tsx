"use client";

import type { ComponentProps, ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { cx } from "@/lib/cx";
import { buttonClasses, type ButtonVariant } from "./button";
import { Spinner } from "./spinner";

type SubmitButtonProps = Omit<ComponentProps<"button">, "type"> & {
  variant?: ButtonVariant;
  fullWidth?: boolean;
  /** Shown in place of the label while the form's action runs, e.g. "Sending…". */
  pendingLabel?: ReactNode;
};

/**
 * The submit button of a form with a server action. While the action runs it
 * shows a spinner and is disabled, so an impatient second press sends nothing
 * (`useFormStatus`, per the Next.js forms guide). Every form that changes
 * something uses this, not a bare Button.
 *
 * A form with several, each sending its own `name` and `value` (a week's In, Maybe and Out, #15), shows the spinner
 * on the one pressed only, from the data the form is sending (react.dev, `useFormStatus`'s `data`); all of them wait.
 *
 * Before hydration it is an ordinary submit button, and the form still works.
 */
export function SubmitButton({ variant, fullWidth, pendingLabel, className, children, disabled, ...props }: SubmitButtonProps) {
  const { pending, data } = useFormStatus();
  const sending = pending && (props.name === undefined || data?.get(props.name) === String(props.value));

  return (
    <button
      {...props}
      type="submit"
      disabled={disabled || pending}
      aria-busy={sending || undefined}
      className={cx(buttonClasses(variant, fullWidth), className)}
    >
      {sending && <Spinner />}
      {sending && pendingLabel ? pendingLabel : children}
    </button>
  );
}
