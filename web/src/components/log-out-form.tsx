"use client";

import type { ReactNode } from "react";
import { SubmitButton } from "@/components/ui/submit-button";
import { logout } from "@/lib/actions/players";
import { unsubscribe } from "@/lib/push";

/** How long signing out waits for the browser to end its push subscription. The API forgets the device regardless. */
const PATIENCE_MS = 2000;

/** Logs out, and ends the browser's push subscription, so notifications don't come back by themselves at the next sign-in. */
export function LogOutForm(): ReactNode {
  /** Signs out, once this browser has dropped its notifications, or taken too long to. */
  async function leave(): Promise<void> {
    await Promise.race([unsubscribe().catch(() => undefined), new Promise((resolve) => setTimeout(resolve, PATIENCE_MS))]);
    await logout();
  }

  return (
    <form action={leave}>
      <SubmitButton variant="secondary" fullWidth pendingLabel="Logging out…">
        Log out
      </SubmitButton>
    </form>
  );
}
