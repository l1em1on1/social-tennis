"use client";

import { useRouter } from "next/navigation";
import { useId, useOptimistic, useRef, useState, useTransition, type ReactNode } from "react";
import { Switch, SwitchStatus } from "@/components/ui/switch";
import { setNotificationGroup, setNotifications, setSocialNotifications } from "@/lib/actions/notifications";
import type { NotificationGroup } from "@/lib/notification-groups";
import type { Written } from "@/lib/writes";
import { notificationWords } from "@/words/notifications";

const { switches } = notificationWords;

const SAID = {
  saved: { tone: "good", words: switches.saved },
  failed: { tone: "bad", words: switches.failed },
} as const;

const GROUPS: NotificationGroup[] = ["Games", "Socials", "Leagues", "Managing"];

/**
 * A tap flips it at once (react.dev, `useOptimistic`) and saves it in a
 * transition; a second tap meanwhile flips it back, and Next.js sends the two
 * saves one after the other. Only the last tap's answer is said. A save that
 * fails puts the switch back.
 */
function PreferenceSwitch({
  label,
  on,
  hint,
  save,
}: {
  label: string;
  on: boolean;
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
 * On unless they turn it off, for every Player they hold. The Socials group, in
 * Profiles, stands above it.
 */
export function SocialNotificationSwitch({ socialId, on }: { socialId: string; on: boolean }): ReactNode {
  return <PreferenceSwitch {...switches.social} on={on} save={(next) => setSocialNotifications(socialId, next)} />;
}

/**
 * On unless they turn it off, for every Player they hold and every group
 * (ADR-0040).
 */
export function NotificationSwitch({ on }: { on: boolean }): ReactNode {
  return <PreferenceSwitch {...switches.all} on={on} save={setNotifications} />;
}

/**
 * A group turned off comes nowhere, the bell included. One that's null isn't
 * theirs to have, as managers' for someone who runs no Club, League or Social.
 */
export function NotificationGroupSwitches({ on }: { on: Record<NotificationGroup, boolean | null> }): ReactNode {
  return (
    <div role="group" aria-label={switches.groupsLabel} className="flex flex-col gap-4 border-l-2 border-border pl-4">
      {GROUPS.map((group) => {
        const shown = on[group];
        return (
          shown !== null && (
            <PreferenceSwitch key={group} {...switches.groups[group]} on={shown} save={(next) => setNotificationGroup(group, next)} />
          )
        );
      })}
    </div>
  );
}
