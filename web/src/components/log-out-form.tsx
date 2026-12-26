"use client";

import type { ReactNode } from "react";
import { SubmitButton } from "@/components/ui/submit-button";
import { logout } from "@/lib/actions/players";
import { unsubscribe } from "@/lib/push";
import { profileWords } from "@/words/profiles";

/** How long signing out waits for the browser to end its push subscription. The API forgets the device regardless. */
const PATIENCE_MS = 2000;

/**
 * Ends the browser's push subscription too, so notifications don't come back by
 * themselves at the next sign-in.
 */
export function LogOutForm(): ReactNode {
  async function leave(): Promise<void> {
    await Promise.race([unsubscribe().catch(() => undefined), new Promise((resolve) => setTimeout(resolve, PATIENCE_MS))]);
    await logout();
  }

  return (
    <form action={leave}>
      <SubmitButton variant="secondary" fullWidth pendingLabel={profileWords.account.loggingOut}>
        {profileWords.account.logOut}
      </SubmitButton>
    </form>
  );
}
