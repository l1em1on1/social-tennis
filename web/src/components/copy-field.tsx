"use client";

import { copyWords as words } from "@/words/controls";
import { useState, useSyncExternalStore, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";

const noSubscription = (): (() => void) => () => {};

/**
 * Read-only, so a long press selects it on any phone. The Copy button is only
 * where the browser allows the clipboard (a secure page only); if it refuses
 * the copy anyway, the button selects the value instead.
 */
export function CopyField({ id, label, hint, value }: { id: string; label: string; hint?: string; value: string }): ReactNode {
  const canCopy = useSyncExternalStore(
    noSubscription,
    () => window.isSecureContext && navigator.clipboard !== undefined,
    () => false,
  );
  const [copied, setCopied] = useState<boolean | null>(null);

  return (
    <div className="flex flex-col gap-2">
      <Field id={id} label={label} hint={hint}>
        {(control) => <Input {...control} readOnly value={value} onFocus={(event) => event.currentTarget.select()} />}
      </Field>
      {canCopy && (
        <Button
          variant="secondary"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(value);
              setCopied(true);
            } catch {
              setCopied(false);
              (document.getElementById(id) as HTMLInputElement | null)?.select();
            }
          }}
        >
          {copied ? words.copied : copied === false ? words.refused : words.copy}
        </Button>
      )}
    </div>
  );
}
