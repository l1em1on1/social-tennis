"use client";
import { manageWords } from "@/words/manage";

import type { ReactNode } from "react";
import { ConfirmSheet } from "@/components/ui/confirm-sheet";
import { SwitchForm } from "@/components/ui/switch-form";
import { turnOffJoinLink, turnOnJoinLink } from "@/lib/actions/clubs";

/** Off asks first: the link already shared never works again. */
export function JoinLinkSwitch({ clubId, on }: { clubId: string; on: boolean }): ReactNode {
  const fields = { clubId };
  return (
    <ConfirmSheet
      title={manageWords.offTitle}
      action={turnOffJoinLink}
      fields={fields}
      confirm={manageWords.off}
      trigger={(open, pending) => (
        <SwitchForm
          action={on ? turnOffJoinLink : turnOnJoinLink}
          fields={fields}
          label={manageWords.toggle}
          on={on}
          ask={on ? open : undefined}
          saving={pending}
        >
          {on ? manageWords.enabled : manageWords.disabled}
        </SwitchForm>
      )}
    >
      {manageWords.offHint}
    </ConfirmSheet>
  );
}
