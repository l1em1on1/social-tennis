"use client";

import { useState, useSyncExternalStore, useTransition, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import { SwitchStatus } from "@/components/ui/switch";
import { offersPush, turnDown } from "@/lib/push";
import { CANT_PUSH, onReturn, pushedNews, pushSaid, usePushDevice, type PushGroups, type PushSaid } from "./use-push-device";

/** The first thing that would come, as a reason to turn them on. */
function offerTitle({ games, socials }: PushGroups): string {
  if (games) return "Know when your game's on";
  return socials ? "Know if your social's off" : "Know when someone wants to join";
}

/**
 * Offers notifications on the phone or browser in hand, on Home, so nobody has to find the switch in Profiles
 * (`PushDeviceSwitch`). Not where they're on, turned down or off here before, or can't be had: only the browser knows, so it
 * comes once the page is running. Nor with every group off, as nothing would come. Turned on, it says so, until the page is next opened.
 */
export function PushOfferCard({
  on,
  publicKey,
  userId,
  groups,
}: {
  on: boolean;
  publicKey: string;
  userId: string;
  /** Their switches for each group in Profiles: it offers only what would come. */
  groups: PushGroups;
}): ReactNode {
  const { support, turnOn } = usePushDevice({ on, publicKey, userId });
  const offered = useSyncExternalStore(
    onReturn,
    () => offersPush(userId),
    () => false,
  );
  const [saving, startTransition] = useTransition();
  const [said, setSaid] = useState<PushSaid | null>(null);
  const [dismissed, setDismissed] = useState(false);

  // Once tapped, it stays to say what became of it.
  const answering = saving || said !== null;
  const news = pushedNews(groups);
  if (!news || dismissed || support === null || support === "none") return null;
  if (!answering && (on || !offered || support === "blocked")) return null;

  /** Takes the offer away, and has this browser remember the no. */
  function dismiss(): void {
    turnDown();
    setDismissed(true);
  }

  return (
    <Card title={offerTitle(groups)}>
      <div className="flex flex-col gap-4">
        {said !== "on" && (
          <>
            <p className="text-fg-muted">
              {support === "ready"
                ? `We can tell you on this device when ${news}, even with the app closed. It won't say who's playing.`
                : CANT_PUSH[support]}
            </p>
            <div className="flex flex-wrap gap-3">
              {support === "ready" && (
                <Button disabled={saving} onClick={() => startTransition(async () => setSaid(await turnOn()))}>
                  {saving && <Spinner />}
                  Turn on notifications
                </Button>
              )}
              <Button variant="secondary" disabled={saving} onClick={dismiss}>
                No thanks
              </Button>
            </div>
          </>
        )}
        {/* Blocked just now, the words above say what to do. */}
        <SwitchStatus said={said && support === "ready" ? pushSaid(said, groups) : null} />
        {support === "ready" && <p className="text-sm text-fg-muted">You can change this in Profiles any time.</p>}
      </div>
    </Card>
  );
}
