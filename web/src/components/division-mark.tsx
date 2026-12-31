import { divisionMarkWords as words } from "@/words/controls";
import type { ReactNode } from "react";

/**
 * One width up to 99 so the names line up, with room to spare for a font whose
 * digits run wide. The word is there for a screen reader, and for anyone
 * reading the page's text.
 */
export function DivisionMark({ division }: { division: number }): ReactNode {
  return (
    <span
      title={words.title(division)}
      className="relative inline-flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full border-2 border-accent px-0.5 align-middle text-xs leading-none font-bold text-accent tabular-nums"
    >
      <span className="sr-only">{words.prefix}</span>
      {division}
    </span>
  );
}
