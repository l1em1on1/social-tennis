import { clubEventWords } from "@/words/club-events";
import type { ReactNode } from "react";
import { LinkRow } from "@/components/ui/link-row";
import { Section } from "@/components/ui/section";
import type { components } from "@/lib/api/schema";

type LeagueWithPlayersGone = components["schemas"]["LeagueWithPlayersGone"];

/**
 * Nothing withdraws their Team by itself: each League opens its own page, where
 * a manager withdraws it or swaps in a new partner.
 */
export function ClubPlayersGone({ leagues }: { leagues: LeagueWithPlayersGone[] }): ReactNode {
  return (
    <Section id="players-gone" title={clubEventWords.left}>
      <p className="text-sm text-fg-muted">{clubEventWords.leftHint}</p>
      <ul className="divide-y divide-border">
        {leagues.map((league) => (
          <LinkRow key={league.id} href={`/manage/leagues/${league.id}`} title={league.name}>
            <p>{league.players.join(", ")}</p>
          </LinkRow>
        ))}
      </ul>
    </Section>
  );
}
