import type { ReactNode } from "react";
import { DoneState, ErrorState } from "@/components/ui/states";
import type { SocialDraw } from "@/lib/social";
import type { Query } from "@/lib/writes/core";
import { socialGameNotices, socialScoreNotices } from "@/words/social-score-notices";

/**
 * `scoreSocialGame` and `addSocialGame` land on the week's page, its managers'
 * or its members', so both show this (ADR-0042).
 */
export function SocialScoreNotice({ query, draw }: { query: Query; draw: SocialDraw | null }): ReactNode {
  const notice = socialScoreNotices.read(query) ?? socialGameNotices.read(query);
  if (!notice) return null;
  if (notice.kind === "refused") return <ErrorState {...notice.words} />;
  const said = notice.code === "saved" ? notice.words(draw, query.game) : notice.words;
  if (!said) return null;
  return <DoneState>{said}</DoneState>;
}
