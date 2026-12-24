import { useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { turnOffDevice, turnOnDevice } from "@/lib/actions/notifications";
import { claim, ownDevice, pushSupport, subscribe, turnDown, unsubscribe, type PushSupport } from "@/lib/push";
import type { Written } from "@/lib/writes";

/** Why notifications can't be turned on in this browser, and what to do about it. */
export const CANT_PUSH: Record<Exclude<PushSupport, "ready">, string> = {
  blocked: "You've blocked notifications for this app. Allow them in your phone or browser's settings, then come back here.",
  "home-screen": "On an iPhone or iPad, add the app to your Home Screen first. Then open it from there and turn this on.",
  none: "This browser can't show notifications. Try your phone.",
};

/** What became of a tap, for whatever was tapped to say. */
export const PUSH_SAID = {
  on: { tone: "good", words: "All set! We'll tell you here when a game date's agreed or cleared, or a social week's off or back on." },
  off: { tone: "good", words: "Got it! No more notifications on this device." },
  "not-allowed": { tone: "bad", words: "They're still off. To turn them on, tap again and allow notifications." },
  failed: { tone: "bad", words: "That didn't save. Try again." },
} as const;

export type PushSaid = keyof typeof PUSH_SAID;

/** The member may allow or block notifications in the browser's own settings, and come back. */
export function onReturn(changed: () => void): () => void {
  document.addEventListener("visibilitychange", changed);
  return () => document.removeEventListener("visibilitychange", changed);
}

/** What a component gets to turn this device on and off with. */
interface PushDeviceControls {
  /** What this browser can do; null until it has said. */
  support: PushSupport | null;
  turnOn: () => Promise<PushSaid>;
  turnOff: () => Promise<PushSaid>;
}

/**
 * Turning notifications on and off for the phone or browser in hand (ADR-0040): what this browser can do, which only
 * it knows (null until then), and both ways, each answering what to say. Turning on asks the member first, so call it
 * straight from a tap.
 *
 * The browser may have dropped the subscription, as when notifications were blocked and allowed again, or hold one for
 * a signing key since replaced: nothing would come, so where the API has it `on`, it's turned off there too.
 */
export function usePushDevice({ on, publicKey, userId }: { on: boolean; publicKey: string; userId: string }): PushDeviceControls {
  const support = useSyncExternalStore(onReturn, pushSupport, () => null);
  const router = useRouter();

  useEffect(() => {
    if (!on || support !== "ready") return;
    ownDevice(userId, publicKey)
      .then(async (device) => {
        if (!device) await turnOffDevice();
      })
      // It asks again the next time the page opens.
      .catch(() => undefined);
  }, [on, support, userId, publicKey]);

  /**
   * A session that has gone lands on signing in: the API's 401 says where, and with no cookie left the proxy turns the
   * save away, and then this page too, once it's read again.
   */
  function refusal(saved?: Exclude<Written, "saved">): PushSaid {
    if (saved) router.replace(saved.refused);
    else router.refresh();
    return "failed";
  }

  /** Asks the browser, then saves this device. */
  async function subscribeAndSave(): Promise<PushSaid> {
    const device = await subscribe(publicKey);
    if (!device) return "not-allowed";
    // Before it's saved: the page shows it on as the save answers, and looks for this User's subscription.
    claim(userId);
    const saved = await turnOnDevice(device).catch(() => undefined);
    if (saved === "saved") return "on";
    await unsubscribe();
    return refusal(saved);
  }

  /** Stops it in the browser, then for the API. */
  async function unsubscribeAndSave(): Promise<PushSaid> {
    // Their no is the tap, whether or not the rest works.
    turnDown();
    // The browser's half before the save: left for after an answer that never comes, it would be turned on again as the
    // app opens.
    await unsubscribe();
    const saved = await turnOffDevice();
    if (saved !== "saved") return refusal(saved);
    return "off";
  }

  return {
    support,
    turnOn: () => subscribeAndSave().catch(() => refusal()),
    turnOff: () => unsubscribeAndSave().catch(() => refusal()),
  };
}
