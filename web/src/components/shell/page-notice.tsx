"use client";

import type { ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { ErrorState } from "@/components/ui/states";
import { pageNotices } from "@/lib/writes/core";

/**
 * What any page says of a write that conflicted with how things are, when nothing has words for why (ADR-0042).
 * In the app's layout, so every page a write lands on says it. The layout reads the query with `useSearchParams`.
 */
export function PageNotice(): ReactNode {
  const notice = pageNotices.read(Object.fromEntries(useSearchParams()));
  return notice ? <ErrorState {...notice.words} /> : null;
}
