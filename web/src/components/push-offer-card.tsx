"use client";

import { useState, useSyncExternalStore, useTransition, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import { SwitchStatus } from "@/components/ui/switch";
import { offersPush, turnDown } from "@/lib/push";
import { pushWords } from "@/words/notifications";
import { onReturn, pushedNews, pushSaid, usePushDevice, type PushGroups, type PushSaid } from "./use-push-device";

const { offer } = pushWords;

function offerTitle({ games, socials }: PushGroups): string {
  if (games) return offer.title.games;
  return socials ? offer.title.socials : offer.title.managing;
}

/**
 * On Home, so nobody has to find `PushDeviceSwitch` in Profiles. Not where
 * they're on, turned down or off here before, or can't be had: only the browser
 * knows, so it comes once the page is running. Nor with every group off, as
 * nothing would come.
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
  /** It offers only what would come. */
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

  function dismiss(): void {
    turnDown();
    setDismissed(true);
  }

  return (
    <Card title={offerTitle(groups)}>
      <div className="flex flex-col gap-4">
        {said !== "on" && (
          <>
            <p className="text-fg-muted">{support === "ready" ? offer.description(news) : pushWords.cant[support]}</p>
            <div className="flex flex-wrap gap-3">
              {support === "ready" && (
                <Button disabled={saving} onClick={() => startTransition(async () => setSaid(await turnOn()))}>
                  {saving && <Spinner />}
                  {offer.turnOn}
                </Button>
              )}
              <Button variant="secondary" disabled={saving} onClick={dismiss}>
                {offer.dismiss}
              </Button>
            </div>
          </>
        )}
        {/* Blocked just now, the words above say what to do. */}
        <SwitchStatus said={said && support === "ready" ? pushSaid(said, groups) : null} />
        {support === "ready" && <p className="text-sm text-fg-muted">{offer.changeLater}</p>}
      </div>
    </Card>
  );
}
