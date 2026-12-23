"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useState, useSyncExternalStore, useTransition, type ReactNode } from "react";
import { Switch, SwitchStatus } from "@/components/ui/switch";
import { turnOffDevice, turnOnDevice } from "@/lib/actions/notifications";
import type { Written } from "@/lib/writes";
import { claim, ownDevice, pushSupport, subscribe, unsubscribe, type PushSupport } from "@/lib/push";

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

/** In place of `SAID.on` while Games is off, which the member may change after this is said. */
const ON_GAMES_OFF = { tone: "good", words: "This device is on. Turn Games on above to hear about game dates." } as const;

/** The member may allow or block notifications in the browser's own settings, and come back. */
function onReturn(changed: () => void): () => void {
  document.addEventListener("visibilitychange", changed);
  return () => document.removeEventListener("visibilitychange", changed);
}

/**
 * Notifications on the phone or browser in hand, on Profiles (ADR-0040): off until the member turns it on, when the
 * browser asks whether to allow them. It moves only once that's answered and saved. Where a browser can't, it says why
 * instead, which only the browser knows: nothing until then. The browser may also have dropped the subscription, as when
 * notifications were blocked and allowed again, or hold one for a signing key since replaced: nothing would come, so it's turned off for the API too.
 */
export function PushDeviceSwitch({
  on,
  publicKey,
  userId,
  games,
}: {
  on: boolean;
  publicKey: string;
  userId: string;
  /** Their Games group is on: what comes to a device is a Game's Date, so with it off nothing would. */
  games: boolean;
}): ReactNode {
  const support = useSyncExternalStore(onReturn, pushSupport, () => null);
  const [saving, startTransition] = useTransition();
  const [said, setSaid] = useState<keyof typeof SAID | null>(null);
  const hintId = useId();
  const router = useRouter();

  useEffect(() => {
    if (!on || support !== "ready") return;
    ownDevice(userId, publicKey)
      .then(async (device) => {
        if (!device) await turnOffDevice();
      })
      // Profiles asks again the next time it opens.
      .catch(() => undefined);
  }, [on, support, userId, publicKey]);

  if (support === null) return null;
  if (support !== "ready") {
    return (
      <div className="flex flex-col gap-1">
        <p className="font-medium">Notifications on this device</p>
        <p className="text-sm text-fg-muted">{CANT[support]}</p>
      </div>
    );
  }

  /**
   * A session that has gone lands on signing in: the API's 401 says where, and with no cookie left the proxy turns the
   * save away, and then this page too, once it's read again.
   */
  function refusal(saved?: Exclude<Written, "saved">): "failed" {
    if (saved) router.replace(saved.refused);
    else router.refresh();
    return "failed";
  }

  /** Asks the browser, then saves this device: what to say of it. */
  async function turnOn(): Promise<keyof typeof SAID> {
    const device = await subscribe(publicKey);
    if (!device) return "not-allowed";
    // Before it's saved: the page shows it on as the save answers, and looks for this User's subscription.
    claim(userId);
    const saved = await turnOnDevice(device).catch(() => undefined);
    if (saved === "saved") return "on";
    await unsubscribe();
    return refusal(saved);
  }

  /** Stops it in the browser, then for the API: what to say of it. */
  async function turnOff(): Promise<keyof typeof SAID> {
    // The browser's half first: left for after an answer that never comes, it would be turned on again as the app opens.
    await unsubscribe();
    const saved = await turnOffDevice();
    if (saved !== "saved") return refusal(saved);
    return "off";
  }

  /** Turns this device on or off, and says how it went. */
  function toggle(): void {
    // The browser may be asking: a second tap has nothing to add.
    if (saving) return;
    setSaid(null);
    startTransition(async () => {
      setSaid(await (on ? turnOff() : turnOn()).catch(() => refusal()));
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <Switch label="Notifications on this device" on={on} saving={saving} hintId={hintId} onToggle={toggle} />
      <p id={hintId} className="text-sm text-fg-muted">
        {!games
          ? "Only game dates come here for now, and you've turned Games off above."
          : on
            ? "We'll tell you here when a game date's agreed. It won't say who's playing."
            : "Hear when a game date's agreed, even with the app closed."}
      </p>
      <SwitchStatus said={said === "on" && !games ? ON_GAMES_OFF : said && SAID[said]} />
    </div>
  );
}
