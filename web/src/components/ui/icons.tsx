import type { ReactNode } from "react";
import { cx } from "@/lib/cx";

/**
 * Owned rather than a library (ADR-0014). Always decorative: whatever shows one
 * names it in words or an `aria-label`.
 */
const paths = {
  share: "M12 15V3m-4 4 4-4 4 4M7 10H4v11h16V10h-3",
  check: "M4 12l5 5L20 6",
  stats: "M4 20h16M6 16v-4m6 4V4m6 12V8",

  trash: "M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  up: "M6 15l6-6 6 6",
  down: "M6 9l6 6 6-6",
  next: "M9 5l7 7-7 7",
  previous: "M15 5l-7 7 7 7",
  pencil: "M4 20l1-4L16 5l3 3L8 19zM14 7l3 3",
  leave: "M14 4H5v16h9M10 12h11M17 8l4 4-4 4",
  personMinus: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M16 11h6",
  personPlus: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M16 11h6M19 8v6",
  unlink: "M10 14l-2 2a3.5 3.5 0 0 1-5-5l3-3M14 10l2-2a3.5 3.5 0 0 1 5 5l-3 3M9 3v3M3 8h3M15 21v-3M21 16h-3",
  // Two arrows passing: a partner swapped.
  swap: "M7 4 3 8l4 4M3 8h14M17 12l4 4-4 4M21 16H7",
  refresh: "M19.4 9A8 8 0 1 0 20 12M20 4v5h-5",
  // A spreadsheet.
  table: "M4 5h16v14H4zM4 10h16M4 14.5h16M10 5v14",
  bell: "M6 16V10.5a6 6 0 0 1 12 0V16l2 2H4zM10 21h4M12 4.5V3",
  // A month page, its two rings and its heading's line.
  calendar: "M4 6h16v14H4zM4 10.5h16M8 3v5M16 3v5",
  // Three bars: a handle to drag a row by.
  grip: "M5 8h14M5 12h14M5 16h14",
} as const;

export type IconName = keyof typeof paths;

/** `:where` weighs nothing, so a size in `className` wins whichever comes first in Tailwind's stylesheet. */
export function Icon({ name, className }: { name: IconName; className?: string }): ReactNode {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={cx(
        "shrink-0 fill-none stroke-current stroke-2 [stroke-linecap:round] [stroke-linejoin:round] [:where(&)]:size-5",
        // Three dots: drawn as round caps, so a heavier stroke.
        name === "more" && "stroke-[3]",
        className,
      )}
    >
      <path d={paths[name]} />
    </svg>
  );
}
