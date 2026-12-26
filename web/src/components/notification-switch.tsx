"use client";

import { useRouter } from "next/navigation";
import { useId, useOptimistic, useRef, useState, useTransition, type ReactNode } from "react";
import { Switch, SwitchStatus } from "@/components/ui/switch";
import { setNotificationGroup, setNotifications, setSocialNotifications } from "@/lib/actions/notifications";
import type { NotificationGroup } from "@/lib/notification-groups";
import type { Written } from "@/lib/writes";

const SAID = {
  saved: { tone: "good", words: "Got it! Your preference is saved." },
  failed: { tone: "bad", words: "That didn't save. Try again." },
} as const;

/** Each group's switch, in the order Profiles shows them. */
const GROUPS: { group: NotificationGroup; label: string; hint: { on: string; off: string } }[] = [
  {
    group: "Games",
    label: "Games",
    hint: {
      on: "When your game's date is agreed, moved or cleared, its score goes in or changes, or you're picked as a sub or not needed.",
      off: "You won't hear about game dates, scores or being a sub.",
    },
  },
  {
    group: "Socials",
    label: "Socials",
    hint: {
      on: "When a week opens for replies or needs players, you're invited to a social, you get a place or lose it, you're taken off a list, or a week you're on the list for changes.",
      off: "You won't hear about weeks opening, calls for players, invitations, places or changes to a week.",
    },
  },
  {
    group: "Leagues",
    label: "Clubs and leagues",
    hint: {
      on: "When a club or league answers a request to join or withdraw, yours or your partner's, or your league starts or moves to a new stage. Under the bell only.",
      off: "You won't hear when you get into a club or league, whether you can withdraw, or when your league starts or moves on.",
    },
  },
  {
    group: "Managing",
    label: "For managers",
    hint: {
      on: "When someone asks to join a club or league you look after, or to withdraw from a league, or a social you run is short of players.",
      off: "You won't hear when someone asks to join or withdraw, or a social is short of players.",
    },
  },
];

/**
 * One of the signed-in User's own switches. A tap flips it at once (react.dev, `useOptimistic`) and saves it in a
 * transition, with a spinner until the server answers; a second tap meanwhile flips it back, and Next.js sends the two
 * saves one after the other. Only the last tap's answer is said. A save that fails puts the switch back as it was
 * saved, and says so. A session that has gone lands on signing in.
 */
function PreferenceSwitch({
  label,
  on,
  hint,
  save,
}: {
  label: string;
  on: boolean;
  /** What it does, as it stands. */
  hint: { on: string; off: string };
  save: (on: boolean) => Promise<Written>;
}): ReactNode {
  const router = useRouter();
  const [shown, setShown] = useOptimistic(on);
  const [saving, startTransition] = useTransition();
  const [said, setSaid] = useState<"saved" | "failed" | null>(null);
  const hintId = useId();
  // Which tap is the latest: only its save's answer is said.
  const latestTap = useRef(0);

  /** Flips the switch at once, and saves it. */
  function toggle(): void {
    const next = !shown;
    const tap = ++latestTap.current;
    setSaid(null);
    startTransition(async () => {
      setShown(next);
      const saved = await save(next).catch(() => undefined);
      if (typeof saved === "object") {
        router.replace(saved.refused);
        return;
      }
      if (tap === latestTap.current) {
        setSaid(saved ?? "failed");
      }
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <Switch label={label} on={shown} saving={saving} hintId={hintId} onToggle={toggle} />
      <p id={hintId} className="text-sm text-fg-muted">
        {shown ? hint.on : hint.off}
      </p>
      <SwitchStatus said={said && SAID[said]} />
    </div>
  );
}

/**
 * One Social's own switch, on its page: whether the member hears when a week of it opens for replies, or needs players. On unless they turn
 * it off, for every Player they hold. The Socials group, in Profiles, stands above it.
 */
export function SocialNotificationSwitch({ socialId, on }: { socialId: string; on: boolean }): ReactNode {
  return (
    <PreferenceSwitch
      label="Tell me when a week opens or needs players"
      on={on}
      hint={{
        on: "We'll say when you can reply, and when it's short, as long as Socials is on in Profiles.",
        off: "You'll still hear if a week you're on the list for changes.",
      }}
      save={(next) => setSocialNotifications(socialId, next)}
    />
  );
}

/** The main switch, on Profiles (ADR-0040): on unless they turn it off, for every Player they hold and every group. */
export function NotificationSwitch({ on }: { on: boolean }): ReactNode {
  return (
    <PreferenceSwitch
      label="All notifications"
      on={on}
      hint={{
        on: "They show under the bell, at the top. Pick which ones you get below.",
        off: "You won't get any updates. Sign-in links still come.",
      }}
      save={setNotifications}
    />
  );
}

/**
 * A switch for each group, under the main one while that's on. A group turned off comes nowhere, the bell included. One
 * that's null isn't theirs to have, as managers' for someone who runs no Club, League or Social.
 */
export function NotificationGroupSwitches({ on }: { on: Record<NotificationGroup, boolean | null> }): ReactNode {
  return (
    <div role="group" aria-label="Which notifications you get" className="flex flex-col gap-4 border-l-2 border-border pl-4">
      {GROUPS.map(({ group, label, hint }) => {
        const shown = on[group];
        return (
          shown !== null && (
            <PreferenceSwitch key={group} label={label} on={shown} hint={hint} save={(next) => setNotificationGroup(group, next)} />
          )
        );
      })}
    </div>
  );
}
