import { pagerWords as words } from "@/words/controls";
import type { ReactNode } from "react";
import { ButtonLink } from "@/components/ui/button";

interface PagerProps {
  /** "users" gives "Pages of users". */
  label: string;
  previousHref?: string;
  nextHref?: string;
}

/**
 * Links, not buttons: each page is a URL. Previous stays on the left and Next
 * on the right, so they don't swap sides between pages.
 */
export function Pager({ label, previousHref, nextHref }: PagerProps): ReactNode {
  if (!previousHref && !nextHref) {
    return null;
  }
  return (
    <nav aria-label={words.label(label)} className="flex justify-between gap-2">
      {previousHref ? (
        <ButtonLink href={previousHref} variant="secondary">
          {words.previous}
        </ButtonLink>
      ) : (
        <span />
      )}
      {nextHref && (
        <ButtonLink href={nextHref} variant="secondary">
          {words.next}
        </ButtonLink>
      )}
    </nav>
  );
}

/** "51–100 of 312", 1-based. Empty when the page is. */
export function pageRange(offset: number, count: number, total: number): string {
  return count > 0 ? words.range({ first: offset + 1, last: offset + count, total }) : "";
}
