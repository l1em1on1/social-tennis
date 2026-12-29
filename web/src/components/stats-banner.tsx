import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "@/components/ui/icons";
import { LinkPending } from "@/components/ui/link-pending";

export function StatsBanner({ href, children }: { href: string; children: ReactNode }): ReactNode {
  return (
    <Link
      href={href}
      className="group relative flex min-h-13 items-center gap-3 overflow-hidden rounded-md bg-court px-4 py-2 text-court-fg shadow-card"
    >
      <Icon name="stats" className="size-6 text-ball" />
      <span className="min-w-0 flex-1 font-bold wrap-anywhere group-hover:underline">{children}</span>
      <svg aria-hidden="true" viewBox="0 0 84 52" className="-my-2 h-13 w-20 shrink-0 self-center">
        <g fill="none" stroke="currentColor" strokeWidth="1.5" opacity=".35" transform="rotate(-25 42 26)">
          <path d="M15 -25v110M22 -25v110M65 -25v110M72 -25v110M15 33h57M22 4h43M43 4v29" />
        </g>
        <circle cx="52" cy="21" r="8" className="fill-ball" />
        <path d="M46 16q9 0 8 12M50 13q0 7 10 8" className="fill-none stroke-court" />
      </svg>
      <LinkPending>
        <Icon name="next" />
      </LinkPending>
    </Link>
  );
}
