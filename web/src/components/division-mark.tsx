import type { ReactNode } from "react";

/**
 * A Division before names, in a row's space: its number in a ring, one width up to 99 so the names line up, with room to
 * spare for a font whose digits run wide. The word is there for a screen reader, and for anyone reading the page's text.
 */
export function DivisionMark({ division }: { division: number }): ReactNode {
  return (
    <span
      title={`Division ${division}`}
      className="relative inline-flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full border-2 border-accent px-0.5 align-middle text-xs leading-none font-bold text-accent tabular-nums"
    >
      <span className="sr-only">Division </span>
      {division}
    </span>
  );
}
