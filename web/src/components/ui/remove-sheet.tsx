"use client";

import { ConfirmSheet, type ConfirmSheetProps } from "./confirm-sheet";
import { IconButton } from "./icon-button";

/** A row's Remove, which asks first (`ConfirmSheet`). */
export function RemoveSheet({
  label,
  ...sheet
}: ConfirmSheetProps & {
  /** The row's button as a screen reader hears it, starting with its word: "Remove Anna Smith". */
  label: string;
}) {
  return (
    <ConfirmSheet
      {...sheet}
      trigger={(open, pending) => (
        <IconButton icon="trash" tone="danger" word="Remove" label={label} aria-haspopup="dialog" pending={pending} onClick={open} />
      )}
    />
  );
}
