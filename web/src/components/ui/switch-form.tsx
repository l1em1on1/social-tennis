"use client";

import { useId, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { type FormFields, HiddenFields } from "./hidden-fields";
import { Switch } from "./switch";

/**
 * A switch that saves by submitting a form, so it works without script too, with what it does as it stands under it.
 * Where the other way can't simply be undone, a tap opens a `ConfirmSheet` instead (`ask`), which saves it.
 */
export function SwitchForm({
  action,
  fields,
  label,
  on,
  ask,
  saving = false,
  children,
}: {
  /** Turns it to the other way from `on`. */
  action: (formData: FormData) => Promise<void>;
  fields: FormFields;
  label: string;
  on: boolean;
  /** Opens the sheet that asks first. Without script the tap saves, as any switch's does. */
  ask?: () => void;
  /** Whether what the sheet asked is still being saved. */
  saving?: boolean;
  children: ReactNode;
}): ReactNode {
  const hintId = useId();
  return (
    <form
      action={action}
      onSubmit={
        ask &&
        ((event) => {
          event.preventDefault();
          ask();
        })
      }
      className="flex flex-col gap-1"
    >
      <HiddenFields fields={fields} />
      <SubmitSwitch label={label} on={on} hintId={hintId} saving={saving} />
      <p id={hintId} className="text-sm text-fg-muted">
        {children}
      </p>
    </form>
  );
}

/** The switch itself, which sends its form at a tap and shows a spinner until it's saved. */
function SubmitSwitch({ saving, ...props }: { label: string; on: boolean; hintId: string; saving: boolean }): ReactNode {
  const { pending } = useFormStatus();
  return <Switch {...props} saving={pending || saving} />;
}
