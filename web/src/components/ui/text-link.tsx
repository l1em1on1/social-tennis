import Link from "next/link";
import type { ReactNode } from "react";
import { LinkPending } from "./link-pending";

/** A link on a line of its own, 44px high to tap. One inside a sentence is a plain underlined `Link`. */
export function TextLink({ href, children }: { href: string; children: ReactNode }): ReactNode {
  return (
    <Link href={href} className="inline-flex min-h-11 items-center gap-2 self-start font-medium text-accent underline">
      {children}
      <LinkPending />
    </Link>
  );
}
