"use client";

import { useTransition, type ReactNode } from "react";
import { type FormFields, HiddenFields } from "./hidden-fields";
import { IconButton } from "./icon-button";
import { SheetDialog, useSheetFor } from "./sheet";
import { SubmitButton } from "./submit-button";

/**
 * A row's Remove, which asks first: a sheet that says what follows, then the red button that does it. The sheet is
 * made when it's first opened, so a long list doesn't hold one a row. It closes as it's sent, so the row's own button shows it's working.
 */
export function RemoveSheet({
  label,
  title,
  action,
  fields,
  confirm,
  children,
}: {
  /** The row's button as a screen reader hears it, starting with its word: "Remove Anna Smith". */
  label: string;
  title: string;
  action: (formData: FormData) => Promise<void>;
  fields: FormFields;
  /** The red button's words. */
  confirm: string;
  /** What follows. */
  children: ReactNode;
}) {
  const { dialogRef, chosen: opened, open } = useSheetFor<true>();
  const [removing, startRemoving] = useTransition();
  const remove = (formData: FormData) =>
    startRemoving(async () => {
      await action(formData);
    });
  return (
    <>
      <IconButton
        icon="trash"
        tone="danger"
        word="Remove"
        label={label}
        aria-haspopup="dialog"
        pending={removing}
        onClick={() => open(true)}
      />
      {opened && (
        <SheetDialog dialogRef={dialogRef} title={title}>
          <p className="text-fg-muted">{children}</p>
          <form action={remove}>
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
