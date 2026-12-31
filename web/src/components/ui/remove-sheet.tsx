"use client";

import { removeWord } from "@/words/controls";
import type { ReactNode } from "react";
import { ConfirmSheet, type ConfirmSheetProps } from "./confirm-sheet";
import { IconButton } from "./icon-button";

export function RemoveSheet({
  label,
  ...sheet
}: ConfirmSheetProps & {
  /** Starts with the button's word: "Remove Anna Smith". */
  label: string;
}): ReactNode {
  return (
    <ConfirmSheet
      {...sheet}
      trigger={(open, pending) => (
        <IconButton icon="trash" tone="danger" word={removeWord} label={label} aria-haspopup="dialog" pending={pending} onClick={open} />
      )}
    />
  );
}
