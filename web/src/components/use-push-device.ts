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

/** Which of the member's own groups are on, of those with news that goes to a device: not Clubs and leagues. */
export interface PushGroups {
  games: boolean;
  socials: boolean;
  /** For those who run a Club, a League or a Social; null for anyone else. */
  managing: boolean | null;
  /** Whether that group has anything to push for them: not for a League manager alone, whose news stays under the bell. */
  managingPushed: boolean;
}

/**
 * What would come to a device, to follow "when": only news in a group that's on, so none with them all off. What counts as
 * news, the groups' own switches say (`notification-switch.tsx`).
 */
export function pushedNews({ games, socials, managing, managingPushed }: PushGroups): string | null {
  const news = [...(games ? ["your games"] : []), ...(socials ? ["your socials"] : [])];
  const whens = [
    ...(news.length > 0 ? [`there's news of ${news.join(", or of ")}`] : []),
    ...(managing && managingPushed ? ["someone asks to join a club you look after, or a social you run is short of players"] : []),
  ];
  return whens.length > 0 ? whens.join(", or ") : null;
}

/** What became of a tap, but for turning it on, whose words follow the groups (`pushSaid`). */
const PUSH_SAID = {
  off: { tone: "good", words: "Got it! No more notifications on this device." },
  "not-allowed": { tone: "bad", words: "They're still off. To turn them on, tap again and allow notifications." },
  failed: { tone: "bad", words: "That didn't save. Try again." },
} as const;

export type PushSaid = "on" | keyof typeof PUSH_SAID;

/** What to say of a tap. The member may change the groups after it's said, and the words keep to them. */
export function pushSaid(said: PushSaid, groups: PushGroups): { tone: "good" | "bad"; words: string } {
  if (said !== "on") return PUSH_SAID[said];
  const news = pushedNews(groups);
  return {
    tone: "good",
    words: news
      ? `All set! We'll tell you here when ${news}.`
      : "This device is on. Pick something to hear about above, and we'll tell you here.",
  };
}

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
