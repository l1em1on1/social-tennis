"use client";

import { useId, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { type FormFields, HiddenFields } from "./hidden-fields";
import { Switch } from "./switch";

/**
 * Submits a form, so it works without script too. Where the other way can't
 * simply be undone, a tap only opens a `ConfirmSheet` (`ask`), which saves it.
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
  action: (formData: FormData) => Promise<void>;
  fields: FormFields;
  label: string;
  on: boolean;
  /** Opens the sheet that asks first. The switch then never submits, so a tap before the page is ready does nothing (ADR-0042). */
  ask?: () => void;
  saving?: boolean;
  children: ReactNode;
}): ReactNode {
  const hintId = useId();
  return (
    <form action={action} className="flex flex-col gap-1">
      <HiddenFields fields={fields} />
      <SubmitSwitch label={label} on={on} hintId={hintId} saving={saving} ask={ask} />
      <p id={hintId} className="text-sm text-fg-muted">
        {children}
      </p>
    </form>
  );
}

function SubmitSwitch({
  saving,
  ask,
  ...props
}: {
  label: string;
  on: boolean;
  hintId: string;
  saving: boolean;
  ask?: () => void;
}): ReactNode {
  const { pending } = useFormStatus();
  const busy = pending || saving;
  return <Switch {...props} saving={busy} onToggle={ask && (() => !busy && ask())} />;
}
