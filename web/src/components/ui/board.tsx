import type { ReactNode } from "react";
import { cx } from "@/lib/cx";

/** A club's board by the courts, for scores: chalk on its green, in both themes. `title` is a section's heading. */
export function Board({ title, children }: { title?: string; children: ReactNode }): ReactNode {
  return (
    <div className="flex flex-col gap-3 rounded-md bg-board p-3 text-board-fg shadow-card sm:p-4 [&_:focus-visible]:outline-ball">
      {title && <h3 className="text-sm font-bold tracking-[0.2em] text-ball uppercase">{title}</h3>}
      {children}
    </div>
  );
}

/** A number hung on the board. Lit is the ball's yellow: whoever won, or the reader's own. */
export const tileClasses = (lit: boolean): string =>
  cx(
    "inline-flex items-center justify-center rounded-sm font-bold whitespace-nowrap",
    lit ? "bg-ball text-ball-fg" : "bg-court text-court-fg",
  );
