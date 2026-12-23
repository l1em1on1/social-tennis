import { NamedAsPartner } from "@/components/league-partner-request";
import { LeagueSetupLines } from "@/components/league-setup-lines";
import { hasWithdrawn, LeaveLeague, WithdrawalState } from "@/components/league-withdrawal";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { components } from "@/lib/api/schema";
import { formatDate, formatDates } from "@/lib/dates";
import { isDoubles, typeLabel } from "@/lib/league";
import { andList } from "@/lib/list";

type PlayerLeague = components["schemas"]["PlayerLeague"];

/** Where the Player stands, beside the League's name. Once they've withdrawn, the card says that itself. */
function StatusBadge({ league }: { league: PlayerLeague }) {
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
function WhatsNext({ league }: { league: PlayerLeague }) {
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
 * what they do next, the way to its ladder once there is one, and last, leaving. How it's played is on the ladder's
 * page, and here only until there is one.
 */
export function LeagueCard({ league, playerId }: { league: PlayerLeague; playerId: string }) {
  return (
    <Card title={league.name} aria-label={league.name} aside={<StatusBadge league={league} />}>
      <div className="flex flex-col gap-3">
        <div className="text-sm text-fg-muted">
          {league.stage ? (
            <p>
              {typeLabel(league.type)} · {formatDates(league.startDate, league.endDate)}
            </p>
          ) : (
            <>
              <p>{typeLabel(league.type)}</p>
              <LeagueSetupLines setup={league} />
            </>
          )}
        </div>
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
        {league.stage && (
          <div className="flex flex-wrap gap-2">
            <ButtonLink
              href={`/leagues/${league.id}`}
              variant={league.ended ? "secondary" : "primary"}
              aria-label={`Open the ladder of ${league.name}`}
            >
              Open the ladder
            </ButtonLink>
            <LeaveLeague league={league} playerId={playerId} />
          </div>
        )}
        <NamedAsPartner league={league} />
      </div>
    </Card>
  );
}
