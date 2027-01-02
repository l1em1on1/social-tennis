import type { ReactNode } from "react";
import { ChallengeRow } from "@/components/challenge-row";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { setsOf, sideOf, type Challenge } from "@/lib/challenges";
import { formatShortDay } from "@/lib/dates";
import { formatSets } from "@/lib/score";
import { challengeWords } from "@/words/challenges";
import { gameListWords } from "@/words/game-lists";

/** Seen from the Player's side, their games first. */
export function ChallengeResults({ challenges, playerId }: { challenges: Challenge[]; playerId: string }): ReactNode {
  const words = challengeWords.results;
  return (
    <Card>
      {challenges.length > 0 ? (
        <ul aria-label={words.title} className="divide-y divide-border text-sm">
          {challenges.map((challenge) => (
            <ChallengeRow key={challenge.id} challenge={challenge} playerId={playerId} aside={<Outcome {...{ challenge, playerId }} />}>
              <p>
                <span className="font-mono">{formatSets(setsOf(challenge), sideOf(challenge, playerId))}</span>
                {challenge.score?.retired ? gameListWords.retired : ""} · {formatShortDay(challenge.date)}
              </p>
            </ChallengeRow>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-fg-muted">{words.none}</p>
      )}
    </Card>
  );
}

function Outcome({ challenge, playerId }: { challenge: Challenge; playerId: string }): ReactNode {
  const winner = challenge.score?.winner ?? null;
  if (winner === null) return <Badge>{challengeWords.results.level}</Badge>;
  const won = winner === sideOf(challenge, playerId);
  return <Badge tone={won ? "success" : "neutral"}>{won ? gameListWords.won : gameListWords.lost}</Badge>;
}
