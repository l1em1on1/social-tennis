import type { ReactNode } from "react";
import { DoneState, ErrorState } from "@/components/ui/states";
import type { Query } from "@/lib/writes/core";
import { manageCoachingNotices } from "@/words/coaching";

export function ManageCoachingNotice({ query }: { query: Query }): ReactNode {
  const notice = manageCoachingNotices.read(query);
  if (!notice) return null;
  return notice.kind === "refused" ? <ErrorState {...notice.words} /> : <DoneState>{notice.words}</DoneState>;
}
