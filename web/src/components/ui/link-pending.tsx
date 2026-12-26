"use client";

import { useLinkStatus } from "next/link";
import type { ReactNode } from "react";
import { Spinner } from "./spinner";

/**
 * Goes inside a `<Link>` (`useLinkStatus`). On a cold server the next page
 * takes seconds, and without this the tap looks ignored.
 */
export function LinkPending({ children, className }: { children?: ReactNode; className?: string }): ReactNode {
  const { pending } = useLinkStatus();
  return pending ? <Spinner className={className} /> : children;
}
