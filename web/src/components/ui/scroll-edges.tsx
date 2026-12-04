"use client";

import { type ReactNode, type RefObject, useEffect, useRef, useState } from "react";
import { cx } from "@/lib/cx";

/** Whether a row that scrolls sideways has more before what shows, after it, or neither: it all fits. */
export type ScrollEdges = { before: boolean; after: boolean };

/**
 * The fades for a side with more (#347 review): the last 2.5rem of that side goes to nothing, so a card or a column
 * cut by the edge reads as "there's more". Tailwind's mask utilities, which combine when both sides fade.
 */
export const FADE_BEFORE = "mask-l-from-[calc(100%_-_2.5rem)]";
export const FADE_AFTER = "mask-r-from-[calc(100%_-_2.5rem)]";

/**
 * Follows a sideways scroller's edges: on scroll, and when it or what it holds changes size. Until the browser runs
 * it, neither side has more, so the page as served shows no arrows and no fade, and still scrolls.
 */
export function useScrollEdges<T extends HTMLElement>(): [RefObject<T | null>, ScrollEdges] {
  const ref = useRef<T>(null);
  const [edges, setEdges] = useState<ScrollEdges>({ before: false, after: false });
  useEffect(() => {
    const scroller = ref.current;
    if (!scroller) {
      return;
    }
    const update = () => {
      // A pixel's slack each side: a zoomed page scrolls by fractions.
      const before = scroller.scrollLeft > 1;
      const after = scroller.scrollLeft < scroller.scrollWidth - scroller.clientWidth - 1;
      setEdges((edges) => (edges.before === before && edges.after === after ? edges : { before, after }));
    };
    update();
    scroller.addEventListener("scroll", update, { passive: true });
    const resized = new ResizeObserver(update);
    resized.observe(scroller);
    for (const child of scroller.children) {
      resized.observe(child);
    }
    return () => {
      scroller.removeEventListener("scroll", update);
      resized.disconnect();
    };
  }, []);
  return [ref, edges];
}

/**
 * A region that scrolls sideways on its own, labelled by `labelledBy`, and takes focus so a keyboard scrolls it too
 * (axe, scrollable-region-focusable). Its end fades while there's more that way (#347 review). Its start never fades:
 * the board keeps its names there.
 */
export function ScrollRegion({ labelledBy, className, children }: { labelledBy: string; className?: string; children: ReactNode }) {
  const [region, edges] = useScrollEdges<HTMLDivElement>();
  return (
    <div ref={region} role="region" aria-labelledby={labelledBy} tabIndex={0} className={cx(className, edges.after && FADE_AFTER)}>
      {children}
    </div>
  );
}
