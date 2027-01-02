import type { ReactNode } from "react";
import { ChallengeBadge } from "@/components/challenge-badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { LinkRow } from "@/components/ui/link-row";
import { Phrases } from "@/components/ui/phrases";
import { UnderVersus, Versus } from "@/components/ui/versus";
import { describeWhen, namesOn, yoursToAnswer, type Challenge } from "@/lib/challenges";
import { cx } from "@/lib/cx";
import { challengeWords as words } from "@/words/challenges";
import { gameListWords } from "@/words/game-lists";

function ChallengeRow({ challenge, playerId }: { challenge: Challenge; playerId: string }): ReactNode {
  const side = challenge.players.find((player) => player.playerId === playerId)?.side === 2 ? 2 : 1;
  const partners = challenge.players.filter((player) => player.side === side && player.playerId !== playerId).map((player) => player.name);
  return (
    <LinkRow
      href={`/challenges/${challenge.id}`}
      title={
        <Versus
          sides={[
            partners.length > 0 && gameListWords.withPartners(partners),
            <strong key="opponents">{gameListWords.opponents(namesOn(challenge, side === 1 ? 2 : 1))}</strong>,
          ]}
        />
      }
      aside={<ChallengeBadge challenge={challenge} />}
    >
      <UnderVersus>
        <p>
          <Phrases>{describeWhen(challenge)}</Phrases>
        </p>
        <p>
          {challenge.clubName} · {words.kind[challenge.kind]}
        </p>
      </UnderVersus>
    </LinkRow>
  );
}

export function ChallengesCard({ challenges, playerId }: { challenges: Challenge[]; playerId: string }): ReactNode {
  return (
    <Card
      title={words.card.title}
      aria-label={words.card.title}
      className={cx(challenges.some((challenge) => yoursToAnswer(challenge).length > 0) && "border-l-4 border-warning")}
    >
      {challenges.length > 0 ? (
        <ul aria-label={words.card.label} className="divide-y divide-border text-sm">
          {challenges.map((challenge) => (
            <ChallengeRow key={challenge.id} challenge={challenge} playerId={playerId} />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-fg-muted">{words.card.none}</p>
      )}
      <ButtonLink href="/challenges/new" variant="secondary" className="mt-4">
        {words.challenge}
      </ButtonLink>
    </Card>
  );
}
