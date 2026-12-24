import Link from "next/link";
import type { ReactNode } from "react";
import { cx } from "@/lib/cx";
import { Icon } from "./icons";
import { LinkPending } from "./link-pending";

/**
 * A row of a list that opens something: every list of Leagues, Socials, weeks or Games uses it, in a `<ul>` with
 * `divide-y divide-border`. The arrow says it can be tapped, as a phone has no hover to show it, and turns into a
 * spinner until the page arrives.
 *
 * Tapping anywhere on the row opens it, yet it holds one link, named by `title` alone: a screen reader hears a short
 * name, and Tab stops once. The link's `::after` covers the row, so put no other link or button in one.
 */
export function LinkRow({
  href,
  title,
  aside,
  action,
  children,
}: {
  href: string;
  /** What it opens, and the link's name. */
  title: ReactNode;
  /** At the right of the title, before the arrow: a Badge, or a Score. */
  aside?: ReactNode;
  /** A word beside the arrow, for a row that opens something to do: "Settle". It joins the link's name. */
  action?: string;
  /** Quiet lines under the title and `aside`, with the row's full width, so few of them wrap on a phone. */
  children?: ReactNode;
}): ReactNode {
  return (
    <li
      className={cx(
        "group relative flex min-h-12 flex-col justify-center py-2",
        // Room for the arrow, which is inside the link and placed on the row.
        action ? "pr-18" : "pr-7",
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <Link
          href={href}
          className="min-w-0 font-medium break-words text-accent outline-none group-hover:underline after:absolute after:inset-0 after:rounded-md focus-visible:after:outline-2 focus-visible:after:outline-accent"
        >
          {title}
          {/* The spinner needs to be inside the link (Next.js docs, `useLinkStatus`). The space keeps the name's words apart. */}
          <span className="absolute inset-y-0 right-0 flex items-center gap-0.5 text-xs font-semibold">
            {action && <> {action}</>}
            <LinkPending className="size-5">
              <Icon name="next" />
            </LinkPending>
          </span>
        </Link>
        {aside && <div className="flex shrink-0 items-center gap-2">{aside}</div>}
      </div>
      {children && <div className="flex flex-col gap-0.5 text-sm break-words text-fg-muted">{children}</div>}
    </li>
  );
}
