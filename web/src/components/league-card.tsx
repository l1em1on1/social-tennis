import type { ReactNode } from "react";
import { NamedAsPartner } from "@/components/league-partner-request";
import { hasWithdrawn, LeaveLeague, WithdrawalState } from "@/components/league-withdrawal";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Phrases } from "@/components/ui/phrases";
import type { components } from "@/lib/api/schema";
import { formatDate, formatDates } from "@/lib/dates";
import { isDoubles, typeLabel } from "@/lib/league";
import { andList } from "@/lib/list";

type PlayerLeague = components["schemas"]["PlayerLeague"];

/** Where the Player stands, beside the League's name. Once they've withdrawn, the card says that itself. */
function StatusBadge({ league }: { league: PlayerLeague }): ReactNode {
  if (league.ended) return <Badge>Ended</Badge>;
  if (hasWithdrawn(league)) return null;
  if (!league.stage) return <Badge tone="accent">Joined</Badge>;
  if (!league.place) return <Badge>Not on the ladder</Badge>;
  return <Badge tone="accent">Division {league.place.division}</Badge>;
}

/**
 * What the Player does next: who they play and by when; or that the ladder comes with the start, that they're off it,
 * or that it's over.
 */
function WhatsNext({ league }: { league: PlayerLeague }): ReactNode {
  const { stage, place } = league;
  if (league.ended) {
    return (
      <p className="text-sm">That&apos;s a wrap: the league&apos;s over{place ? `. You finished in Division ${place.division}.` : "."}</p>
    );
  }
  if (!stage) {
    return (
      <p className="text-sm">
        {league.participantCount} {league.participantCount === 1 ? "player" : "players"} so far. The ladder shows up once the manager starts
        the league.
      </p>
    );
  }
  if (!place) {
    return (
      <p className="text-sm">The league&apos;s started, but you&apos;re not on its ladder. If that&apos;s a mistake, ask the manager.</p>
    );
  }
  const opponents = andList(place.opponents.map((opponent) => opponent.names.join(" & ")));
  return (
    <p className="text-sm">
      {league.type === "Foursomes" ? "You play 3 games with and against " : "You play "}
      <strong>{opponents}</strong>
      {league.type !== "Foursomes" && place.opponents.length > 1 && ", once each,"} by <strong>{formatDate(stage.endDate)}</strong>.
    </p>
  );
}

/**
 * A League the Player is in, on Leagues, laid out as a Social's card is: its name and where they stand, when it runs,
 * what they do next, the way to its page, and last, leaving. How it's played and who runs it are on that page.
 */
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
          <p className="text-sm">
            {league.partnerName ? (
              <>
                Partner: <strong>{league.partnerName}</strong>
              </>
            ) : (
              "No partner yet: the manager pairs you up."
            )}
          </p>
        )}
        <WithdrawalState league={league} playerId={playerId} />
        <div className="flex flex-wrap gap-2">
          {/* Before the start its page has no ladder, but says who runs it and how it's played. */}
          <ButtonLink
            href={`/leagues/${league.id}`}
            variant={league.stage && !league.ended ? "primary" : "secondary"}
            aria-label={league.stage ? `Open the ladder of ${league.name}` : `See the league: ${league.name}`}
          >
            {league.stage ? "Open the ladder" : "See the league"}
          </ButtonLink>
          <LeaveLeague league={league} playerId={playerId} />
        </div>
        <NamedAsPartner league={league} takeBack="ghost" />
      </div>
    </Card>
  );
}
