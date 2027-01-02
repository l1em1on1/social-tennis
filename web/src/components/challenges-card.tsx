import type { ReactNode } from "react";
import { ChallengeBadge } from "@/components/challenge-badge";
import { ChallengeRow } from "@/components/challenge-row";
import { ButtonLink } from "@/components/ui/button";
import { ButtonRow } from "@/components/ui/button-stack";
import { Card } from "@/components/ui/card";
import { Phrases } from "@/components/ui/phrases";
import { describeWhen, yoursToAnswer, yoursToConfirm, type Challenge } from "@/lib/challenges";
import { cx } from "@/lib/cx";
import { challengeWords as words } from "@/words/challenges";

export function ChallengesCard({ challenges, playerId }: { challenges: Challenge[]; playerId: string }): ReactNode {
  return (
    <Card
      title={words.card.title}
      aria-label={words.card.title}
      className={cx(
        challenges.some((challenge) => yoursToAnswer(challenge).length > 0 || yoursToConfirm(challenge)) && "border-l-4 border-warning",
      )}
    >
      {challenges.length > 0 ? (
        <ul aria-label={words.card.label} className="divide-y divide-border text-sm">
          {challenges.map((challenge) => (
            <ChallengeRow key={challenge.id} challenge={challenge} playerId={playerId} aside={<ChallengeBadge challenge={challenge} />}>
              <p>
                <Phrases>{describeWhen(challenge)}</Phrases>
              </p>
            </ChallengeRow>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-fg-muted">{words.card.none}</p>
      )}
      <div className="mt-4">
        <ButtonRow>
          <ButtonLink href="/challenges/new" variant="secondary">
            {words.challenge}
          </ButtonLink>
          <ButtonLink href="/challenges" variant="ghost">
            {words.results.open}
          </ButtonLink>
        </ButtonRow>
      </div>
    </Card>
  );
}
