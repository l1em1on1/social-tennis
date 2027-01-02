import type { ReactNode } from "react";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { yoursToAnswer, type Challenge } from "@/lib/challenges";
import { challengeWords } from "@/words/challenges";

const TONES: Record<Challenge["state"], BadgeTone> = {
  Waiting: "neutral",
  On: "success",
  Declined: "danger",
  Cancelled: "danger",
  Expired: "neutral",
};

export function ChallengeBadge({ challenge }: { challenge: Challenge }): ReactNode {
  return yoursToAnswer(challenge).length > 0 ? (
    <Badge tone="warning">{challengeWords.state.yours}</Badge>
  ) : (
    <Badge tone={TONES[challenge.state]}>{challengeWords.state[challenge.state]}</Badge>
  );
}
