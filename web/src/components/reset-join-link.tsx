"use client";
import { manageWords } from "@/words/manage";

import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmSheet } from "@/components/ui/confirm-sheet";
import { Spinner } from "@/components/ui/spinner";
import { resetJoinLink } from "@/lib/actions/clubs";

/** Asks first: the link already shared stops working. */
export function ResetJoinLink({ clubId }: { clubId: string }): ReactNode {
  return (
    <ConfirmSheet
      title={manageWords.resetTitle}
      action={resetJoinLink}
      fields={{ clubId }}
      confirm={manageWords.resetConfirm}
      trigger={(open, pending) => (
        <Button variant="secondary" aria-haspopup="dialog" disabled={pending} aria-busy={pending || undefined} onClick={open}>
          {pending && <Spinner />}
          {pending ? manageWords.resetting : manageWords.reset}
        </Button>
      )}
    >
      {manageWords.resetHint}
    </ConfirmSheet>
  );
}
