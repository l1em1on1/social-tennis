import { leagueWords as words } from "@/words/leagues";
import type { ReactNode } from "react";
import { NamedAsPartner } from "@/components/league-partner-request";
import { hasWithdrawn, LeaveLeague, WithdrawalState } from "@/components/league-withdrawal";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Phrases } from "@/components/ui/phrases";
import type { components } from "@/lib/api/schema";
import { formatDate, formatDates } from "@/lib/dates";
import { isDoubles } from "@/lib/league";
import { typeLabel } from "@/words/league-setup";
import { andList } from "@/lib/list";

type PlayerLeague = components["schemas"]["PlayerLeague"];

/** Once they've withdrawn, the card says that itself. */
function StatusBadge({ league }: { league: PlayerLeague }): ReactNode {
  if (league.ended) return <Badge>{words.ended}</Badge>;
  if (hasWithdrawn(league)) return null;
  if (!league.stage) return <Badge tone="accent">{words.joined}</Badge>;
  if (!league.place) return <Badge>{words.missing}</Badge>;
  return <Badge tone="accent">{words.division(league.place.division)}</Badge>;
}

function WhatsNext({ league }: { league: PlayerLeague }): ReactNode {
  const { stage, place } = league;
  if (league.ended) {
    return <p className="text-sm">{words.finished(place?.division)}</p>;
  }
  if (!stage) {
    return <p className="text-sm">{words.players(league.participantCount)}</p>;
  }
  if (!place) {
    return <p className="text-sm">{words.notPlaced}</p>;
  }
  const opponents = andList(place.opponents.map((opponent) => opponent.names.join(" & ")));
  return (
    <p className="text-sm">
      {words.games({
        opponents,
        foursomes: league.type === "Foursomes",
        multiple: place.opponents.length > 1,
        end: formatDate(stage.endDate),
      })}
    </p>
  );
}

export function LeagueCard({ league, playerId }: { league: PlayerLeague; playerId: string }): ReactNode {
  return (
    <Card title={league.name} aria-label={league.name} aside={<StatusBadge league={league} />}>
      <div className="flex flex-col gap-3">
        <p className="text-sm text-fg-muted">
          <Phrases>{`${typeLabel(league.type)} · ${formatDates(league.startDate, league.endDate)}`}</Phrases>
        </p>
        {/* Once the Team has withdrawn, that's where the Player stands: nobody to play. */}
        {!hasWithdrawn(league) && <WhatsNext league={league} />}
        {isDoubles(league.type) && (league.partnerName || !league.ended) && (
          <p className="text-sm">{league.partnerName ? words.partner(league.partnerName) : words.noPartner}</p>
        )}
        <WithdrawalState league={league} playerId={playerId} />
        <div className="flex flex-wrap gap-2">
          {/* Before the start its page has no ladder, but says who runs it and how it's played. */}
          <ButtonLink
            href={`/leagues/${league.id}`}
            variant={league.stage && !league.ended ? "primary" : "secondary"}
            aria-label={league.stage ? words.openLabel(league.name) : words.seeLabel(league.name)}
          >
            {league.stage ? words.open : words.see}
          </ButtonLink>
          <LeaveLeague league={league} playerId={playerId} />
        </div>
        <NamedAsPartner league={league} takeBack="ghost" />
      </div>
    </Card>
  );
}
