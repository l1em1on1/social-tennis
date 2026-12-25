"use client";

import { type ReactNode, useRef } from "react";
import { IconButton } from "@/components/ui/icon-button";
import { FADE_AFTER, FADE_BEFORE, RING_FOR_ROW, useScrollEdges } from "@/components/ui/scroll-edges";
import { cx } from "@/lib/cx";

/**
 * One Player's night as a row of round cards. While every card fits, they share the row's width: one round is one
 * wide card. Past that, each keeps its width and the row scrolls sideways: a phone swipes it, ‹ and › beside the
 * heading move a card at a time (a mouse can't drag a row), and the side with more fades. The row takes focus, so a
 * keyboard scrolls it too (axe, scrollable-region-focusable); its wrapper shows its ring, which its fade would clip
 * (`RING_FOR_ROW`).
 *
 * An arrow at its end stays focusable, marked unavailable, so pressing it to the end doesn't drop focus to the page.
 * A press while the row is still moving goes on from where the last one was heading, so two quick presses move two
 * cards: scroll-snap would otherwise pull the second back to the card the first was leaving.
 */
export function NightRow({ id, name, children }: { id: string; name: string; children: ReactNode }): ReactNode {
  const [row, edges] = useScrollEdges<HTMLOListElement>();
  // Where the last press sent the row, while it may still be getting there.
  const heading = useRef<{ left: number; until: number } | null>(null);
  const cards = `${id}-cards`;
  /**
   * Moves the row by one card, smoothly unless the member asks for less motion. `at` is the press's time (the event's
   * timeStamp, on performance.now()'s clock), so render stays pure.
   */
  const scroll = (direction: -1 | 1, at: number): void => {
    const scroller = row.current;
    const card = scroller?.firstElementChild;
    if (!scroller || !card) {
      return;
    }
    const step = card.getBoundingClientRect().width + (Number.parseFloat(getComputedStyle(scroller).columnGap) || 0);
    const from = heading.current && heading.current.until > at ? heading.current.left : Math.round(scroller.scrollLeft / step) * step;
    const left = Math.max(0, Math.min(scroller.scrollWidth - scroller.clientWidth, from + direction * step));
    heading.current = { left, until: at + 600 };
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    scroller.scrollTo({ left, behavior: still ? "auto" : "smooth" });
  };
  /** The button to the earlier or later rounds. At the end of the row it stays, turned off, so focus isn't lost. */
  const arrow = (direction: -1 | 1, more: boolean): ReactNode => (
    <IconButton
      icon={direction < 0 ? "previous" : "next"}
      label={`${name}'s ${direction < 0 ? "earlier" : "later"} rounds`}
      aria-controls={cards}
      aria-disabled={!more}
      onClick={(event) => more && scroll(direction, event.timeStamp)}
      className="aria-disabled:cursor-not-allowed aria-disabled:opacity-50 aria-disabled:hover:bg-transparent"
    />
  );
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h3 id={id} className="text-xl font-black break-words">
          {name}&apos;s night
        </h3>
        {(edges.before || edges.after) && (
          <div className="-my-2 flex shrink-0 gap-1">
            {arrow(-1, edges.before)}
            {arrow(1, edges.after)}
          </div>
        )}
      </div>
      <div className={cx(RING_FOR_ROW, "-mx-4 has-[>:focus-visible]:outline-accent")}>
        <ol
          ref={row}
          id={cards}
          aria-labelledby={id}
          tabIndex={0}
          className={cx(
            "relative flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pt-1 pb-3",
            edges.before && FADE_BEFORE,
            edges.after && FADE_AFTER,
          )}
        >
          {children}
        </ol>
      </div>
    </section>
  );
}
