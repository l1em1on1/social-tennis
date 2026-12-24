import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "./icons";
import { LinkPending } from "./link-pending";

/** The way back, first on a page that another opened, above its title: an arrow and where it goes, "Back to Manage". */
export function BackLink({ href, children }: { href: string; children: ReactNode }): ReactNode {
  return (
    <Link href={href} className="-my-2 inline-flex min-h-11 items-center gap-1 self-start font-medium text-accent hover:underline">
      <LinkPending className="size-5">
        <Icon name="previous" />
      </LinkPending>
      <span className="min-w-0 break-words">{children}</span>
    </Link>
  );
}
