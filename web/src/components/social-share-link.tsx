"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";
import { CopyField } from "@/components/copy-field";
import { Button } from "@/components/ui/button";
import { weekShareWords as words } from "@/words/social-week-share";

const noSubscription = (): (() => void) => () => {};

export function ShareLink({ url, target }: { url: string; target: "reply" | "draw" }): ReactNode {
  const canShare = useSyncExternalStore(
    noSubscription,
    () => typeof navigator.share === "function",
    () => false,
  );
  const [failed, setFailed] = useState(false);
  const link = `${url}#${target}`;
  const label = target === "reply" ? words.vote : words.draw;

  async function share(): Promise<void> {
    setFailed(false);
    try {
      await navigator.share({ url: link });
    } catch (error) {
      if (!(error instanceof Error && error.name === "AbortError")) setFailed(true);
    }
  }

  return (
    <div role="group" aria-label={label} className="flex min-w-0 flex-col gap-2">
      <CopyField id={`share-${target}`} label={label} value={link} />
      {canShare && (
        <Button variant="secondary" onClick={share}>
          {target === "reply" ? words.shareVote : words.shareDraw}
        </Button>
      )}
      {failed && <p role="status">{words.failed}</p>}
    </div>
  );
}
