"use client";

import { useId, useOptimistic, useRef, useState, useTransition } from "react";
import { Switch, SwitchStatus } from "@/components/ui/switch";
import { setNotifications } from "@/lib/actions/players";

const SAID = {
  saved: { tone: "good", words: "Got it! Your preference is saved." },
  failed: { tone: "bad", words: "That didn't save. Try again." },
} as const;

/**
 * The signed-in User's own notification switch, on Profiles (ADR-0040): on unless they turn it off, for every Player
 * they hold. A tap flips it at once (react.dev, `useOptimistic`) and saves it in a transition, with a spinner until
 * the server answers; a second tap meanwhile flips it back, and Next.js sends the two saves one after the other. Only
 * the last tap's answer is said. A save that fails puts the switch back as it was saved, and says so.
 */
export function NotificationSwitch({ on }: { on: boolean }) {
  const [shown, setShown] = useOptimistic(on);
  const [saving, startTransition] = useTransition();
  const [said, setSaid] = useState<"saved" | "failed" | null>(null);
  const hintId = useId();
  // Which tap is the latest: only its save's answer is said.
  const latestTap = useRef(0);

  function toggle() {
    const next = !shown;
    const tap = ++latestTap.current;
    setSaid(null);
    startTransition(async () => {
      setShown(next);
      const saved = await setNotifications(next);
      // Only the latest tap can confirm the preference shown.
      if (tap === latestTap.current) {
        setSaid(saved);
      }
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <Switch label="Game and social notifications" on={shown} saving={saving} hintId={hintId} onToggle={toggle} />
      <p id={hintId} className="text-sm text-fg-muted">
        {shown
          ? "Game dates and social invitations show under the bell, at the top."
          : "You won't get game or social updates. Sign-in links still come."}
      </p>
      <SwitchStatus said={said && SAID[said]} />
    </div>
  );
}
