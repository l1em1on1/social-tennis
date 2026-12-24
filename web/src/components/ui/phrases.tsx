import { Fragment, type ReactNode } from "react";

/**
 * Facts joined by dots, "Summer Doubles · play by 4 Dec 2026", which break onto a new line at a dot, never inside a
 * fact: only one too long for a line of its own wraps.
 */
export function Phrases({ children }: { children: string }): ReactNode {
  return children.split(" · ").map((phrase, index, all) => (
    <Fragment key={index}>
      <span className="inline-block max-w-full">
        {phrase}
        {index < all.length - 1 && " ·"}
      </span>
      {index < all.length - 1 && " "}
    </Fragment>
  ));
}
