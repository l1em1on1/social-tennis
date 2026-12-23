"use client";

import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmSheet } from "@/components/ui/confirm-sheet";
import { Spinner } from "@/components/ui/spinner";
import { resetJoinLink } from "@/lib/actions/clubs";

/** Swaps a Club's join link for a new one, asking first: the one already shared stops working. */
export function ResetJoinLink({ clubId }: { clubId: string }): ReactNode {
  return (
    <ConfirmSheet
      title="Reset the join link?"
      action={resetJoinLink}
      fields={{ clubId }}
      confirm="Reset it"
      trigger={(open, pending) => (
        <Button variant="secondary" aria-haspopup="dialog" disabled={pending} aria-busy={pending || undefined} onClick={open}>
          {pending && <Spinner />}
          {pending ? "Resetting…" : "Reset link"}
        </Button>
      )}
    >
      You get a new link, and the one you&apos;ve shared stops working. Anyone who still has the old one needs the new one to ask to join.
    </ConfirmSheet>
  );
}
