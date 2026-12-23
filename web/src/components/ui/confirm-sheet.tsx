"use client";

import { useTransition, type ReactNode } from "react";
import { type FormFields, HiddenFields } from "./hidden-fields";
import { SheetDialog, useSheetFor } from "./sheet";
import { SubmitButton } from "./submit-button";

export interface ConfirmSheetProps {
  title: string;
  action: (formData: FormData) => Promise<void>;
  fields: FormFields;
  /** The red button's words. */
  confirm: string;
  /** What follows. */
  children: ReactNode;
}

/**
 * Asks before something that can't simply be undone: a sheet that says what follows, then the red button that does it.
 * The sheet is made when it's first opened, so a long list doesn't hold one a row. It closes as it's sent, so the
 * `trigger` shows it's working: it's given what opens the sheet, and whether the action is still running.
 */
export function ConfirmSheet({
  title,
  action,
  fields,
  confirm,
  children,
  trigger,
}: ConfirmSheetProps & { trigger: (open: () => void, pending: boolean) => ReactNode }): ReactNode {
  const { dialogRef, chosen: opened, open } = useSheetFor<true>();
  const [pending, start] = useTransition();
  const send = (formData: FormData): void =>
    start(async () => {
      await action(formData);
    });
  return (
    <>
      {trigger(() => open(true), pending)}
      {opened && (
        <SheetDialog dialogRef={dialogRef} title={title}>
          <p className="text-fg-muted">{children}</p>
          <form action={send}>
            <HiddenFields fields={fields} />
            <SubmitButton variant="danger" fullWidth>
              {confirm}
            </SubmitButton>
          </form>
        </SheetDialog>
      )}
    </>
  );
}
