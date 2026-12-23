import type { ReactNode } from "react";
import { cx } from "@/lib/cx";

const tones = {
  plain: "border-border bg-surface-muted",
  yours: "border-accent bg-accent-muted",
  warning: "border-warning bg-warning-muted",
};

/**
 * Something worth knowing, in a box. Its `tone` is its edge and fill: plain, `yours` for the reader's own, or a
 * warning. `compact` is the smaller box, for inside a Card. One with a `label` is a region of the page by that name. What
 * became of a write is `DoneState` or `ErrorState`.
 */
export function Note({
  tone = "plain",
  compact = false,
  label,
  children,
}: {
  tone?: keyof typeof tones;
  compact?: boolean;
  label?: string;
  children: ReactNode;
}) {
  const className = cx("flex flex-col gap-1 rounded-md border text-sm break-words", tones[tone], compact ? "px-3 py-2" : "px-4 py-3");
  return label ? (
    <section aria-label={label} className={className}>
      {children}
    </section>
  ) : (
    <div role="note" className={className}>
      {children}
    </div>
  );
}
