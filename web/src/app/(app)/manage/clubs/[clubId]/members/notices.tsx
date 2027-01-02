import type { ReactNode } from "react";
import { DoneState, ErrorState } from "@/components/ui/states";
import type { Query } from "@/lib/writes/core";
import { claimNotices, levelNotices, linkNotices } from "@/words/members";

/** A confirmation names the member, whose name travels beside it. */
export function MembersNotice({ query }: { query: Query }): ReactNode {
  const notice = levelNotices.read(query) ?? claimNotices.read(query) ?? linkNotices.read(query);
  if (notice?.kind === "refused") return <ErrorState {...notice.words} />;
  return notice && typeof query.name === "string" ? <DoneState>{notice.words(query.name)}</DoneState> : null;
}
