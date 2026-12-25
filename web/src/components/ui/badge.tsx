import type { ReactNode } from "react";
import { cx } from "@/lib/cx";

export type BadgeTone = "neutral" | "accent" | "success" | "warning" | "danger" | "info" | "court";

const tones: Record<BadgeTone, string> = {
  neutral: "bg-surface-muted text-fg-muted",
  accent: "bg-accent-muted text-accent",
  success: "bg-success-muted text-success",
  warning: "bg-warning-muted text-warning",
  danger: "bg-danger-muted text-danger",
  info: "bg-info-muted text-info",
  // The court's blue: a week's courts and rounds, as the draw's cards are.
  court: "bg-court text-court-fg",
};

/**
 * Small status label. Always carries text — colour is never the only signal. `dashed` gives it a dashed edge in its
 * own colour, for something missing, as the draw marks an empty place.
 */
export function Badge({
  tone = "neutral",
  dashed = false,
  children,
}: {
  tone?: BadgeTone;
  dashed?: boolean;
  children: ReactNode;
}): ReactNode {
  return (
    <span
      className={cx(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap",
        tones[tone],
        dashed && "border-2 border-dashed border-current",
      )}
    >
      {children}
    </span>
  );
}
