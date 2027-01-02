import type { ReactNode } from "react";
import { LinkRow } from "@/components/ui/link-row";
import { UnderVersus, Versus } from "@/components/ui/versus";
import { namesOn, sideOf, type Challenge } from "@/lib/challenges";
import { challengeWords as words } from "@/words/challenges";
import { gameListWords } from "@/words/game-lists";

/** Seen from the Player's side. */
export function ChallengeRow({
  challenge,
  playerId,
  aside,
  children,
}: {
  challenge: Challenge;
  playerId: string;
  aside: ReactNode;
  children: ReactNode;
}): ReactNode {
  const side = sideOf(challenge, playerId);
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
      aside={aside}
    >
      <UnderVersus>
        {children}
        <p>
          {challenge.clubName} · {words.kind[challenge.kind]}
        </p>
      </UnderVersus>
    </LinkRow>
  );
}
