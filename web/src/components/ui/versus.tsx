import type { ReactNode } from "react";
import { cx } from "@/lib/cx";

/**
 * Who plays whom, wherever a Game is listed or titled: a line for each side, both starting on one edge with whatever is
 * under them, and the "v" on a tennis ball after them. With nobody to name first, it's the second side alone and its
 * ball. Read out as "Ann & Bob v Cat & Dan".
 */
export function Versus({ sides: [first, second] }: { sides: readonly [first: ReactNode, second: ReactNode] }): ReactNode {
  return (
    <span className="grid w-fit max-w-full grid-cols-[minmax(0,auto)_auto] items-center gap-x-2">
      {first && <span className="col-start-1 row-start-1 min-w-0">{first} </span>}
      <span
        className={cx(
          "col-start-2 row-start-1 flex size-5 items-center justify-center rounded-full bg-ball font-sans text-xs leading-none font-bold text-ball-fg",
          Boolean(first) && "row-span-2",
        )}
      >
        v
      </span>{" "}
      <span className={cx("col-start-1 min-w-0", first ? "row-start-2" : "row-start-1")}>{second}</span>
    </span>
  );
}
