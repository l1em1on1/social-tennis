"use client";

import { useSearchParams } from "next/navigation";
import { ErrorState } from "@/components/ui/states";
import { pageNotices } from "@/lib/writes/core";

/**
 * What any page says of a write that conflicted with how things are, when nothing has words for why (#288, ADR-0042).
 * In the app's layout, so every page a write lands on says it. A layout doesn't get the query, hence the hook, which
 * a page rendered per request has on the server too (Next.js docs, `useSearchParams`): it shows without script.
 */
export function PageNotice() {
  const notice = pageNotices.read(Object.fromEntries(useSearchParams()));
  return notice ? <ErrorState {...notice.words} /> : null;
}
