"use client";

import type { ReactNode } from "react";
import { ConfirmSheet } from "@/components/ui/confirm-sheet";
import { SwitchForm } from "@/components/ui/switch-form";
import { turnOffJoinLink, turnOnJoinLink } from "@/lib/actions/clubs";

/** Turns a Club's join link on at a tap, and off once asked: the link already shared never works again. */
export function JoinLinkSwitch({ clubId, on }: { clubId: string; on: boolean }): ReactNode {
  const fields = { clubId };
  return (
    <ConfirmSheet
      title="Turn off the join link?"
      action={turnOffJoinLink}
      fields={fields}
      confirm="Turn it off"
      trigger={(open, pending) => (
        <SwitchForm
          action={on ? turnOffJoinLink : turnOnJoinLink}
          fields={fields}
          label="People can ask to join with a link"
          on={on}
          ask={on ? open : undefined}
          saving={pending}
        >
          {on
            ? "You approve whoever asks, at the top of this page. Turn it off, and this link stops working for good."
            : "Turn it on to get a link to share: whoever opens it can ask to join."}
        </SwitchForm>
      )}
    >
      The link you&apos;ve shared stops working for good. Turn it on again later, and you get a new link to share.
    </ConfirmSheet>
  );
}
