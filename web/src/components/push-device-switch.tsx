"use client";

import { useId, useState, useTransition, type ReactNode } from "react";
import { Switch, SwitchStatus } from "@/components/ui/switch";
import { CANT_PUSH, pushedNews, pushSaid, usePushDevice, type PushGroups, type PushSaid } from "./use-push-device";

/**
 * Notifications on the phone or browser in hand, on Profiles (ADR-0040): off until the member turns it on, when the
 * browser asks whether to allow them. It moves only once that's answered and saved. Where a browser can't, it says why
 * instead, which only the browser knows: nothing until then.
 */
export function PushDeviceSwitch({
  on,
  publicKey,
  userId,
  groups,
}: {
  on: boolean;
  publicKey: string;
  userId: string;
  /** Their switches for each group, above this one on Profiles: only what's on comes here. */
  groups: PushGroups;
}): ReactNode {
  const { support, turnOn, turnOff } = usePushDevice({ on, publicKey, userId });
  const [saving, startTransition] = useTransition();
  const [said, setSaid] = useState<PushSaid | null>(null);
  const hintId = useId();

  if (support === null) return null;
  if (support !== "ready") {
    return (
      <div className="flex flex-col gap-1">
        <p className="font-medium">Notifications on this device</p>
        <p className="text-sm text-fg-muted">{CANT_PUSH[support]}</p>
      </div>
    );
  }

  const news = pushedNews(groups);

  /** Turns this device on or off, and says how it went. */
  function toggle(): void {
    // The browser may be asking: a second tap has nothing to add.
    if (saving) return;
    setSaid(null);
    startTransition(async () => {
      setSaid(await (on ? turnOff() : turnOn()));
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <Switch label="Notifications on this device" on={on} saving={saving} hintId={hintId} onToggle={toggle} />
      <p id={hintId} className="text-sm text-fg-muted">
        {!news
          ? "Nothing comes here until you pick something to hear about above."
          : on
            ? `We'll tell you here when ${news}. It won't say who's playing.`
            : `Hear when ${news}, even with the app closed.`}
      </p>
      <SwitchStatus said={said && pushSaid(said, groups)} />
    </div>
  );
}
