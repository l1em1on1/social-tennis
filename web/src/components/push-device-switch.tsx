"use client";

import { useId, useState, useTransition, type ReactNode } from "react";
import { Switch, SwitchStatus } from "@/components/ui/switch";
import { pushedNews, pushSaid, usePushDevice, type PushGroups, type PushSaid } from "./use-push-device";
import { pushWords } from "@/words/notifications";

/**
 * Off until the member turns it on, when the browser asks whether to allow
 * them: it moves only once that's answered and saved (ADR-0040). Only the
 * browser knows whether it can, so it shows nothing until then.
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
  /** Only what's on comes here. */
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
        <p className="font-medium">{pushWords.label}</p>
        <p className="text-sm text-fg-muted">{pushWords.cant[support]}</p>
      </div>
    );
  }

  const news = pushedNews(groups);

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
      <Switch label={pushWords.label} on={on} saving={saving} hintId={hintId} onToggle={toggle} />
      <p id={hintId} className="text-sm text-fg-muted">
        {!news ? pushWords.hint.noGroups : on ? pushWords.hint.on(news) : pushWords.hint.off(news)}
      </p>
      <SwitchStatus said={said && pushSaid(said, groups)} />
    </div>
  );
}
