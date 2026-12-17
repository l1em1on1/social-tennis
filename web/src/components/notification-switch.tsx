"use client";

import { useId, useOptimistic, useRef, useState, useTransition } from "react";
import { Spinner } from "@/components/ui/spinner";
import { setNotifications } from "@/lib/actions/players";
import { cx } from "@/lib/cx";

/**
 * The signed-in User's own notification switch, on Profiles (ADR-0040): on unless they turn it off, for every Player
 * they hold. A tap flips it at once (react.dev, `useOptimistic`) and saves it in a transition, with a spinner until
 * the server answers; a second tap meanwhile flips it back, and Next.js sends the two saves one after the other. Only
 * the last tap's answer is said. A save that fails puts the switch back as it was saved, and says so.
 */
export function NotificationSwitch({ on }: { on: boolean }) {
  const [shown, setShown] = useOptimistic(on);
  const [saving, startTransition] = useTransition();
  const [said, setSaid] = useState<"on" | "off" | "failed" | null>(null);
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
      // An earlier tap's answer, coming while a later save is still going, would say the opposite of the switch.
      if (tap === latestTap.current) {
        setSaid(saved === "saved" ? (next ? "on" : "off") : "failed");
      }
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        role="switch"
        aria-checked={shown}
        aria-describedby={hintId}
        aria-busy={saving || undefined}
        onClick={toggle}
        className="flex min-h-11 w-full items-center justify-between gap-3 rounded-md text-left"
      >
        <span className="font-medium">Email me about my games and socials</span>
        <span className="flex shrink-0 items-center gap-2">
          {saving && <Spinner className="text-fg-muted" />}
          {/* The track, its knob and On or Off are for the eye: aria-checked says it to a screen reader. */}
          <span
            aria-hidden="true"
            className={cx(
              "relative inline-flex h-7 w-12 items-center rounded-full border-2 transition-colors",
              shown ? "border-accent bg-accent" : "border-border-strong bg-surface-muted",
            )}
          >
            <span
              className={cx(
                "absolute size-5 rounded-full transition-transform motion-reduce:transition-none",
                shown ? "translate-x-5.5 bg-surface" : "translate-x-0.5 bg-fg-muted",
              )}
            />
          </span>
          <span aria-hidden="true" className="w-7 text-sm text-fg-muted">
            {shown ? "On" : "Off"}
          </span>
        </span>
      </button>
      <p id={hintId} className="text-sm text-fg-muted">
        {shown
          ? "We'll email you when someone sets the date for one of your games, ready to add to your calendar, and when you're invited to a social."
          : "We won't email you about your games or socials. Sign-in links still come."}
      </p>
      <p
        role="status"
        className={cx(
          said && "rounded-md border px-3 py-2 text-sm",
          (said === "on" || said === "off") && "border-success bg-success-muted",
          said === "failed" && "border-danger bg-danger-muted",
        )}
      >
        {said === "on" && "Got it! We'll email you about your games and socials."}
        {said === "off" && "Got it! No more emails about your games and socials."}
        {said === "failed" && "That didn't save. Try again."}
      </p>
    </div>
  );
}
