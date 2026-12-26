"use client";

import { useTransition, type ReactNode } from "react";
import { type FormFields, HiddenFields } from "./hidden-fields";
import { SheetDialog, useSheetFor } from "./sheet";
import { SubmitButton } from "./submit-button";

interface Confirm {
  action: (formData: FormData) => Promise<void>;
  confirm: string;
}

export interface ConfirmSheetProps extends Confirm {
  title: string;
  fields: FormFields;
  /** For a sheet that asks which: a red button each. */
  or?: Confirm;
  children: ReactNode;
}

/**
 * For something that can't simply be undone. The sheet is made when it's first
 * opened, so a long list doesn't hold one a row. It closes as it's sent, so the
 * `trigger` shows it's working.
 */
export function ConfirmSheet({
  title,
  action,
  fields,
  confirm,
  or,
  children,
  trigger,
}: ConfirmSheetProps & { trigger: (open: () => void, pending: boolean) => ReactNode }): ReactNode {
  const { dialogRef, chosen: opened, open } = useSheetFor<true>();
  const [pending, start] = useTransition();
  return (
    <>
      {trigger(() => open(true), pending)}
      {opened && (
        <SheetDialog dialogRef={dialogRef} title={title}>
          <p className="text-fg-muted">{children}</p>
          {[{ action, confirm }, ...(or ? [or] : [])].map((choice) => (
            <form
              key={choice.confirm}
              action={(formData) =>
                start(async () => {
                  await choice.action(formData);
                })
              }
            >
              <HiddenFields fields={fields} />
              <SubmitButton variant="danger" fullWidth>
                {choice.confirm}
              </SubmitButton>
            </form>
          ))}
        </SheetDialog>
      )}
    </>
  );
}
