import type { ReactNode } from "react";
import { ResultStatusBadge } from "@/components/result-status-badge";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { canBeScored, yoursToAnswer, yoursToConfirm, type Challenge } from "@/lib/challenges";
import { challengeWords } from "@/words/challenges";

const TONES: Record<Challenge["state"], BadgeTone> = {
  Waiting: "neutral",
  On: "success",
  Declined: "danger",
  Cancelled: "danger",
  Expired: "neutral",
};

export function ChallengeBadge({ challenge }: { challenge: Challenge }): ReactNode {
  const { state, score } = challenge;
  if (yoursToAnswer(challenge).length > 0) return <Badge tone="warning">{challengeWords.state.yours}</Badge>;
  if (score?.status === "Approved") return <ResultStatusBadge status={score.retired ? "retirement" : "played"} />;
  if (score?.status === "Queried") return <ResultStatusBadge status="queried" />;
  if (yoursToConfirm(challenge)) return <ResultStatusBadge status="confirm" />;
  if (score) return <Badge>{challengeWords.state.Waiting}</Badge>;
  return canBeScored(challenge) ? <ResultStatusBadge status="pending" /> : <Badge tone={TONES[state]}>{challengeWords.state[state]}</Badge>;
}
