import type { ReactNode } from "react";
import { DoneState, ErrorState } from "@/components/ui/states";
import type { Query } from "@/lib/writes/core";
import { admissionNotices, clubNotices, removalNotices, roleNotices } from "@/words/admin";
export function AdminNotice({ query }: { query: Query }): ReactNode {
  for (const notice of [admissionNotices.read(query), clubNotices.read(query), roleNotices.read(query), removalNotices.read(query)]) {
    if (notice) return notice.kind === "done" ? <DoneState tone="success">{notice.words}</DoneState> : <ErrorState {...notice.words} />;
  }
  return null;
}
