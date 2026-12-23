import type { ReactNode } from "react";
import { cx } from "@/lib/cx";

/**
 * Who plays whom, wherever a Game is listed or titled: a line for each side, both starting on one edge, and the "v" on a
 * tennis ball before them, where the two meet, however many lines either takes. With nobody to name first, it's the
 * ball and the second side. Read out as "Ann & Bob v Cat & Dan".
 */
export function Versus({ sides: [first, second] }: { sides: readonly [first: ReactNode, second: ReactNode] }): ReactNode {
  return (
    <span className="grid w-fit max-w-full grid-cols-[auto_minmax(0,auto)] items-center gap-x-2">
      {first && <span className="col-start-2 row-start-1">{first} </span>}
      <span
        className={cx(
          "col-start-1 row-start-2 flex size-5 items-center justify-center rounded-full bg-ball font-sans text-xs leading-none font-bold text-ball-fg",
          // Its middle on the line between the two rows.
          Boolean(first) && "-translate-y-1/2 self-start",
        )}
      >
        v
      </span>{" "}
      <span className="col-start-2 row-start-2">{second}</span>
    </span>
  );
}

/** Lines about a Game under its `Versus`, starting where its names do. */
export function UnderVersus({ children }: { children: ReactNode }): ReactNode {
  return <div className="flex flex-col gap-0.5 pl-7">{children}</div>;
}
