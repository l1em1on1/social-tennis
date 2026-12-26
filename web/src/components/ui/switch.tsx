import type { ReactNode } from "react";
import { Spinner } from "./spinner";
import { cx } from "@/lib/cx";

export function Switch({
  label,
  on,
  saving,
  hintId,
  onToggle,
}: {
  label: string;
  on: boolean;
  saving: boolean;
  hintId: string;
  /** Without it, the switch submits its form (`SwitchForm`), once at a time. */
  onToggle?: () => void;
}): ReactNode {
  return (
    <button
      type={onToggle ? "button" : "submit"}
      disabled={!onToggle && saving}
      role="switch"
      aria-checked={on}
      aria-describedby={hintId}
      aria-busy={saving || undefined}
      onClick={onToggle}
      className="flex min-h-11 w-full items-center justify-between gap-3 rounded-md text-left"
    >
      <span className="font-medium">{label}</span>
      <span className="flex shrink-0 items-center gap-2">
        {saving && <Spinner className="text-fg-muted" />}
        {/* The track, its knob and On or Off are for the eye: aria-checked says it to a screen reader. */}
        <span
          aria-hidden="true"
          className={cx(
            "relative inline-flex h-7 w-12 items-center rounded-full border-2 transition-colors",
            on ? "border-accent bg-accent" : "border-border-strong bg-surface-muted",
          )}
        >
          <span
            className={cx(
              "absolute size-5 rounded-full transition-transform motion-reduce:transition-none",
              on ? "translate-x-5.5 bg-surface" : "translate-x-0.5 bg-fg-muted",
            )}
          />
        </span>
        <span aria-hidden="true" className="w-7 text-sm text-fg-muted">
          {on ? "On" : "Off"}
        </span>
      </span>
    </button>
  );
}

export function SwitchStatus({ said }: { said: { tone: "good" | "bad"; words: string } | null }): ReactNode {
  return (
    <p
      role="status"
      className={cx(
        said && "rounded-md border px-3 py-2 text-sm",
        said?.tone === "good" && "border-success bg-success-muted",
        said?.tone === "bad" && "border-danger bg-danger-muted",
      )}
    >
      {said?.words}
    </p>
  );
}
