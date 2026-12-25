import type { ReactNode } from "react";
import { cx } from "@/lib/cx";

/**
 * The app's mark: a tennis ball in its own yellow, its seams in ink, so it reads on the header's blue and on the page
 * alike. Decorative: the app's name always sits beside it.
 */
export function BallMark({ className }: { className?: string }): ReactNode {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={cx("size-7 shrink-0", className)}>
      <circle cx="12" cy="12" r="11" className="fill-ball stroke-ball-fg" strokeWidth="1.2" />
      <path
        d="M4.2 4.6c3.4 3.6 3.4 11.2 0 14.8M19.8 4.6c-3.4 3.6-3.4 11.2 0 14.8"
        className="fill-none stroke-ball-fg [stroke-linecap:round]"
        strokeWidth="1.7"
      />
    </svg>
  );
}
