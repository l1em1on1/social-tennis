import type { ReactNode } from "react";
import { formatDates } from "@/lib/dates";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { LinkRow } from "@/components/ui/link-row";
import { TextLink } from "@/components/ui/text-link";
import { Section } from "@/components/ui/section";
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
}): ReactNode {
  if (!club.canManage && !club.canCreateLeagues && leagues.length === 0 && endedCount === 0) return null;
  const none = endedCount > 0 ? "None running or still to start." : club.canManage ? "No leagues yet." : "You don't run a league here yet.";
  return (
    <Section id="leagues" title="Leagues" count={leagues.length}>
      {leagues.length === 0 ? <p className="text-sm text-fg-muted">{none}</p> : <LeagueRows leagues={leagues} />}
      {endedCount > 0 && <TextLink href={endedLeaguesHref(club.id)}>Ended leagues ({endedCount})</TextLink>}
      {club.canCreateLeagues && (
        <ButtonLink href={`/manage/leagues/new?club=${club.id}`} variant="secondary">
          New league
        </ButtonLink>
      )}
    </Section>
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
