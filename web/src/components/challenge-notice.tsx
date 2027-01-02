import type { ReactNode } from "react";
import { DoneState, ErrorState } from "@/components/ui/states";
import type { Query } from "@/lib/writes/core";
import { challengeNotices } from "@/words/challenges";

export function ChallengeNotice({ query }: { query: Query }): ReactNode {
  const notice = challengeNotices.read(query);
  if (!notice) return null;
  return notice.kind === "refused" ? <ErrorState {...notice.words} /> : <DoneState tone="success">{notice.words}</DoneState>;
}
