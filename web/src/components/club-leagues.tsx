import type { ReactNode } from "react";
import Link from "next/link";
import { formatDates } from "@/lib/dates";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { LinkRow } from "@/components/ui/link-row";
import { Phrases } from "@/components/ui/phrases";
import type { components } from "@/lib/api/schema";
import { endedLeaguesHref } from "@/lib/club";
import { describeStructure, typeLabel } from "@/lib/league";

type ClubLeague = components["schemas"]["ClubLeague"];

/**
 * A Club's Leagues on Manage that still need their managers, ended ones someone's asking to join among them: each
 * opening its own page, a link to the others, which have ended, and "New league" for whoever may create one there. A
 * Club's managers run every League; a League manager the ones they created or were given. Nothing for someone who
 * helps run the Club but runs no League there and can't create one.
 */
export function ClubLeagues({
  club,
  leagues,
  endedCount,
}: {
  club: { id: string; canManage: boolean; canCreateLeagues: boolean };
  leagues: ClubLeague[];
  endedCount: number;
}) {
  if (!club.canManage && !club.canCreateLeagues && leagues.length === 0 && endedCount === 0) return null;
  const none = endedCount > 0 ? "None running or still to start." : club.canManage ? "No leagues yet." : "You don't run a league here yet.";
  return (
    <section aria-labelledby="leagues" className="flex flex-col gap-2">
      <h3 id="leagues" className="font-semibold">
        Leagues ({leagues.length})
      </h3>
      {leagues.length === 0 ? <p className="text-sm text-fg-muted">{none}</p> : <LeagueRows leagues={leagues} />}
      {endedCount > 0 && (
        <Link href={endedLeaguesHref(club.id)} className="inline-flex min-h-11 items-center self-start font-medium text-accent underline">
          Ended leagues ({endedCount})
        </Link>
      )}
      {club.canCreateLeagues && (
        <ButtonLink href={`/manage/leagues/new?club=${club.id}`} variant="secondary">
          New league
        </ButtonLink>
      )}
    </section>
  );
}

/** Leagues, each opening its own page, and "Ended" on one that has, or "Started" on one under way. */
export function LeagueRows({ leagues }: { leagues: ClubLeague[] }): ReactNode {
  return (
    <ul className="divide-y divide-border">
      {leagues.map((league) => (
        <LinkRow
          key={league.id}
          href={`/manage/leagues/${league.id}`}
          title={league.name}
          aside={
            // One above the other: side by side, two leave its lines too little room on a phone.
            <div className="flex flex-col items-end gap-1">
              {league.ended ? <Badge>Ended</Badge> : league.stage && <Badge tone="success">Started</Badge>}
              {league.pendingRequestCount > 0 && <Badge tone="warning">{`${league.pendingRequestCount} asking`}</Badge>}
            </div>
          }
        >
          <p>
            <Phrases>{`${typeLabel(league.type)} · ${describeStructure(league)}`}</Phrases>
          </p>
          <p>
            <Phrases>{`${formatDates(league.startDate, league.endDate)} · ${league.participantCount} in`}</Phrases>
          </p>
        </LinkRow>
      ))}
    </ul>
  );
}
