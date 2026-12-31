import { versusWord } from "@/words/controls";
import type { ReactNode } from "react";
import { cx } from "@/lib/cx";

function Ball({ className }: { className: string }): ReactNode {
  return (
    <span
      className={cx(
        "flex shrink-0 items-center justify-center rounded-full bg-ball font-sans leading-none font-bold text-ball-fg",
        className,
      )}
    >
      {versusWord}
    </span>
  );
}

/**
 * The ball sits where the two lines meet, however many either takes. Read out
 * as "Ann & Bob v Cat & Dan".
 */
export function Versus({ sides: [first, second] }: { sides: readonly [first: ReactNode, second: ReactNode] }): ReactNode {
  return (
    <span className="grid w-fit max-w-full grid-cols-[auto_minmax(0,auto)] items-center gap-x-2">
      {first && <span className="col-start-2 row-start-1">{first} </span>}
      {/* Its middle on the line between the two rows. */}
      <Ball className={cx("col-start-1 row-start-2 size-5 text-xs", Boolean(first) && "-translate-y-1/2 self-start")} />{" "}
      <span className="col-start-2 row-start-2">{second}</span>
    </span>
  );
}

/** Starts where its names do. */
export function UnderVersus({ children }: { children: ReactNode }): ReactNode {
  return <div className="flex flex-col gap-0.5 pl-7">{children}</div>;
}

/** Read out as `Versus` is. */
export function VersusTitle({ sides: [first, second] }: { sides: readonly [first: string, second: string] }): ReactNode {
  return (
    <span className="grid w-fit max-w-full grid-cols-[minmax(0,auto)]">
      <span>{first} </span>
      <span className="my-1 flex items-center gap-2">
        <Ball className="size-6 text-sm" />
        <span className="h-0.5 flex-1 bg-border" />
      </span>{" "}
      <span>{second}</span>
    </span>
  );
}
