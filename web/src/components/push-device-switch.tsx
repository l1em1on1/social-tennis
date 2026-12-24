"use client";

import { useId, useState, useTransition, type ReactNode } from "react";
import { Switch, SwitchStatus } from "@/components/ui/switch";
import { CANT_PUSH, PUSH_SAID, usePushDevice, type PushSaid } from "./use-push-device";

/** In place of `PUSH_SAID.on` while Games is off, which the member may change after this is said. */
const ON_GAMES_OFF = { tone: "good", words: "This device is on. Turn Games on above to hear about game dates." } as const;

/**
 * Notifications on the phone or browser in hand, on Profiles (ADR-0040): off until the member turns it on, when the
 * browser asks whether to allow them. It moves only once that's answered and saved. Where a browser can't, it says why
 * instead, which only the browser knows: nothing until then.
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
        {!games
          ? "Only game dates come here for now, and you've turned Games off above."
          : on
            ? "We'll tell you here when a game date's agreed or cleared, or a social week's off or back on. It won't say who's playing."
            : "Hear when a game date's agreed or cleared, or a social week's off or back on, even with the app closed."}
      </p>
      <SwitchStatus said={said === "on" && !games ? ON_GAMES_OFF : said && PUSH_SAID[said]} />
    </div>
  );
}
