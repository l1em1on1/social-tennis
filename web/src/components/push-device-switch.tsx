"use client";

import { useId, useState, useSyncExternalStore, useTransition } from "react";
import { Switch, SwitchStatus } from "@/components/ui/switch";
import { turnOffDevice, turnOnDevice } from "@/lib/actions/notifications";
import { claim, pushSupport, subscribe, unsubscribe, type PushSupport } from "@/lib/push";

/** Why there's no switch, and what to do about it. */
const CANT: Record<Exclude<PushSupport, "ready">, string> = {
  blocked: "You've blocked notifications for this app. Allow them in your phone or browser's settings, then come back here.",
  "home-screen": "On an iPhone or iPad, add the app to your Home Screen first. Then open it from there and turn this on.",
  none: "This browser can't show notifications. Try your phone.",
};

const SAID = {
  on: { tone: "good", words: "All set! We'll tell you here when a game date's agreed." },
  off: { tone: "good", words: "Got it! No more notifications on this device." },
  "not-allowed": { tone: "bad", words: "They're still off. To turn them on, tap again and allow notifications." },
  failed: { tone: "bad", words: "That didn't save. Try again." },
} as const;

/** The member may allow or block notifications in the browser's own settings, and come back. */
function onReturn(changed: () => void) {
  document.addEventListener("visibilitychange", changed);
  return () => document.removeEventListener("visibilitychange", changed);
}

/**
 * Notifications on the phone or browser in hand, on Profiles (ADR-0040): off until the member turns it on, when the
 * browser asks whether to allow them. It moves only once that's answered and saved. Where a browser can't, it says why
 * instead, which only the browser knows: nothing until then.
 */
export function PushDeviceSwitch({ on, publicKey, userId }: { on: boolean; publicKey: string; userId: string }) {
  const support = useSyncExternalStore(onReturn, pushSupport, () => null);
  const [saving, startTransition] = useTransition();
  const [said, setSaid] = useState<keyof typeof SAID | null>(null);
  const hintId = useId();

  if (support === null) return null;
  if (support !== "ready") {
    return (
      <div className="flex flex-col gap-1">
        <p className="font-medium">Notifications on this device</p>
        <p className="text-sm text-fg-muted">{CANT[support]}</p>
      </div>
    );
  }

  async function turnOn() {
    const device = await subscribe(publicKey);
    if (!device) return "not-allowed";
    if ((await turnOnDevice(device)) !== "saved") return "failed";
    claim(userId);
    return "on";
  }

  async function turnOff() {
    if ((await turnOffDevice()) !== "saved") return "failed";
    await unsubscribe();
    return "off";
  }

  function toggle() {
    // The browser may be asking: a second tap has nothing to add.
    if (saving) return;
    setSaid(null);
    startTransition(async () => {
      setSaid(await (on ? turnOff() : turnOn()).catch(() => "failed" as const));
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <Switch label="Notifications on this device" on={on} saving={saving} hintId={hintId} onToggle={toggle} />
      <p id={hintId} className="text-sm text-fg-muted">
        {on
          ? "We'll tell you here when a game date's agreed. It won't say who's playing."
          : "Hear when a game date's agreed, even with the app closed."}
      </p>
      <SwitchStatus said={said && SAID[said]} />
    </div>
  );
}
