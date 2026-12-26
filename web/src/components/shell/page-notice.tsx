"use client";

import type { ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { ErrorState } from "@/components/ui/states";
import { pageNotices } from "@/lib/writes/core";

/**
 * For a conflict nothing has words for (ADR-0042). In the app's layout, so
 * every page a write lands on says it.
 */
export function PageNotice(): ReactNode {
  const notice = pageNotices.read(Object.fromEntries(useSearchParams()));
  return notice ? <ErrorState {...notice.words} /> : null;
}
