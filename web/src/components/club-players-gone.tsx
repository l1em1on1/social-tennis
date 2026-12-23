import type { ReactNode } from "react";
import { LinkRow } from "@/components/ui/link-row";
import type { components } from "@/lib/api/schema";

type LeagueWithPlayersGone = components["schemas"]["LeagueWithPlayersGone"];

/**
 * A Club's Leagues where a place on the ladder is held by someone no longer in the Club, naming them, for its managers.
 * Nothing withdraws their Team by itself: each League opens its own page, where a manager withdraws it or swaps in a
 * new partner.
 */
export function ClubPlayersGone({ leagues }: { leagues: LeagueWithPlayersGone[] }): ReactNode {
  return (
    <section aria-labelledby="players-gone" className="flex flex-col gap-2">
      <h3 id="players-gone" className="font-semibold">
        Left the club, still in a league
      </h3>
      <p className="text-sm text-fg-muted">
        They&apos;re not in the club any more, but their team keeps its place. On the league&apos;s page, withdraw the team or, in doubles,
        swap in a new partner.
      </p>
      <ul className="divide-y divide-border">
        {leagues.map((league) => (
          <LinkRow key={league.id} href={`/manage/leagues/${league.id}`} title={league.name}>
            <p>{league.players.join(", ")}</p>
          </LinkRow>
        ))}
      </ul>
    </section>
  );
}
