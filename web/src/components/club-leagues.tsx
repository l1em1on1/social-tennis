import { clubEventWords } from "@/words/club-events";
import { leagueWords } from "@/words/leagues";
import { navigationWords } from "@/words/navigation";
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
import { describeStructure, typeLabel } from "@/words/league-setup";

type ClubLeague = components["schemas"]["ClubLeague"];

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
  const none = endedCount > 0 ? clubEventWords.noActiveLeagues : club.canManage ? clubEventWords.noLeagues : clubEventWords.noLeaguesToRun;
  return (
    <Section id="leagues" title={navigationWords.leagues} count={leagues.length}>
      {leagues.length === 0 ? <p className="text-sm text-fg-muted">{none}</p> : <LeagueRows leagues={leagues} />}
      {endedCount > 0 && (
        <TextLink href={endedLeaguesHref(club.id)}>
          {clubEventWords.endedLeagues} ({endedCount})
        </TextLink>
      )}
      {club.canCreateLeagues && (
        <ButtonLink href={`/manage/leagues/new?club=${club.id}`} variant="secondary">
          {clubEventWords.newLeague}
        </ButtonLink>
      )}
    </Section>
  );
}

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
              {league.ended ? <Badge>{leagueWords.ended}</Badge> : league.stage && <Badge tone="success">{clubEventWords.started}</Badge>}
              {league.pendingRequestCount > 0 && <Badge tone="warning">{clubEventWords.asking(league.pendingRequestCount)}</Badge>}
            </div>
          }
        >
          <p>
            <Phrases>{`${typeLabel(league.type)} · ${describeStructure(league)}`}</Phrases>
          </p>
          <p>
            <Phrases>{`${formatDates(league.startDate, league.endDate)} · ${clubEventWords.playersIn(league.participantCount)}`}</Phrases>
          </p>
        </LinkRow>
      ))}
    </ul>
  );
}
