"use client";

import type { MouseEvent, ReactNode } from "react";
import { navigationWords } from "@/words/navigation";

/** The plain link works before JavaScript loads. After that it leaves history alone: Next's router ignores Back to an entry it didn't add. */
export function SkipLink({ to }: { to: string }): ReactNode {
  function skip(event: MouseEvent): void {
    const target = document.getElementById(to);
    if (!target) return;
    event.preventDefault();
    target.scrollIntoView();
    target.focus({ preventScroll: true });
  }

  return (
    <a
      href={`#${to}`}
      onClick={skip}
      // Above the screen until a keyboard reaches it, so it takes no room.
      className="fixed top-2 left-2 z-20 flex min-h-11 -translate-y-20 items-center rounded-md bg-surface px-4 font-bold text-fg focus:translate-y-0 focus-visible:outline-ball"
    >
      {navigationWords.skip}
    </a>
  );
}
