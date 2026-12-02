import Link from "next/link";
import { describeArrangement } from "@/components/game-arrangement";
import { ResultStatusBadge } from "@/components/result-status-badge";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { components } from "@/lib/api/schema";
import { cx } from "@/lib/cx";
import { formatDate } from "@/lib/league";
import { formatSets } from "@/lib/score";

type League = components["schemas"]["PlayerGamesLeague"];
type Game = components["schemas"]["PlayerGame"];
type StandingIn = components["schemas"]["StandingInGame"];

/** The Games still owing the Player a Score: none, not marked not played, and not one a sub plays for them (#11). */
export const owedGames = (league: League, playerId: string) =>
  league.games.filter((game) => !game.score && !game.notPlayed && !game.substitutes.some((sub) => sub.subForPlayerId === playerId));

/** The Games the Player stands in for still owing a Score (#11): theirs to enter. */
export const owedStandingIn = (games: StandingIn[]) => games.filter((game) => !game.score && !game.notPlayed);

/** A Score from the side the Player plays: their games first, and whether they won. */
function fromSide(score: Game["score"], yourSide: Game["yourSide"]) {
  if (!score) return null;
  const side = Number(yourSide) === 1 ? 1 : 2;
  return { line: formatSets(score.sets, side), won: Number(score.winner) === side, retired: score.retired };
}

/**
 * A League's Stage past its deadline and still open (#10), above every card
 * on Home (wireframe P2, "held up"): what holds it up, counted; the ladder
 * names each. Not a live region: it says how things stand when the page loads.
 */
export function HeldUpNotice({ league }: { league: League }) {
  const { stage } = league;
  const unscored = Number(league.unscoredGames);
  const ties = Number(league.openTies);
  // Doubles Teams whose partner leaves at this close (#21 part 4): the manager names each new partner.
  const partners = Number(league.partnersLeaving ?? 0);
  return (
    <section
      aria-label={`${league.leagueName}: Stage held up`}
      className="flex flex-col gap-1 rounded-md border border-warning bg-warning-muted px-4 py-3 text-sm"
    >
      <p className="font-semibold">
        {league.leagueName}: Stage {Number(stage.number)} ended on {formatDate(stage.endDate)} and is held up
      </p>
      <p>
        {unscored > 0 || ties > 0 || partners > 0
          ? `${[
              unscored > 0 && `${unscored} ${unscored === 1 ? "game has" : "games have"} no score`,
              ties > 0 && `${ties} ${ties === 1 ? "tie decides" : "ties decide"} who moves`,
              partners > 0 && `${partners} ${partners === 1 ? "team needs" : "teams need"} a new partner`,
            ]
              .filter((reason): reason is string => Boolean(reason))
              // "A, and B" as before; "A, B, and C" with a new partner too (#21 part 4).
              .reduce(
                (list, reason, index, all) => (index === 0 ? reason : `${list}${index === all.length - 1 ? ", and " : ", "}${reason}`),
                "",
              )
              .replace(/^./, (first) => first.toUpperCase())}. Your manager settles them; scores stay editable until it closes.`
          : "Everything is settled: your manager closes it next."}
      </p>
      <Link href={`/leagues/${league.leagueId}`} className="inline-flex min-h-11 items-center font-medium text-accent underline">
        See what&apos;s waiting
      </Link>
    </section>
  );
}

/**
 * One League on Home (#42, wireframe P2): the Player's Division and Games
 * this Stage, each opening its Match screen, and the deadline. A card with
 * Games owing a Score is the loudest thing on the page: an amber edge, the
 * "Score needed" badge, and a primary button to enter it.
 */
export function PlayerLeagueGames({ league, playerId }: { league: League; playerId: string }) {
  const { stage } = league;
  const division = league.division === null || league.division === undefined ? null : Number(league.division);
  const owed = owedGames(league, playerId);
  return (
    <Card
      title={league.leagueName}
      aria-label={league.leagueName}
      aside={division ? <Badge tone="accent">Division {division}</Badge> : <Badge>Not on the ladder</Badge>}
      className={cx(owed.length > 0 && "border-l-4 border-warning")}
    >
      <div className="flex flex-col gap-3">
        {division === null ? (
          <p className="text-sm text-fg-muted">You&apos;re not on the ladder this Stage. Ask the manager if that&apos;s a mistake.</p>
        ) : (
          <ul aria-label={`Your games in ${league.leagueName}`} className="divide-y divide-border text-sm">
            {league.games.map((game) => {
              const score = fromSide(game.score, game.yourSide);
              return (
                <li key={game.gameId}>
                  <Link href={`/games/${game.gameId}`} className="flex min-h-11 items-center justify-between gap-2 py-2 hover:underline">
                    <span className="min-w-0 break-words">
                      {game.partners.length > 0 && <>With {game.partners.join(" & ")} </>}v <strong>{game.opponents.join(" & ")}</strong>
                      {/* Who stands in (#11): for the Player themselves, said to them. */}
                      {game.substitutes.map((sub) => (
                        <span key={sub.subForPlayerId} className="block text-xs text-fg-muted">
                          {sub.subForPlayerId === playerId ? `${sub.name} is playing for you` : `${sub.name}, sub for ${sub.subFor}`}
                        </span>
                      ))}
                      {score && (
                        <span className="block text-xs text-fg-muted">
                          {score.won ? "Won" : "Lost"} <span className="font-mono">{score.line}</span>
                          {score.retired ? " (retired)" : ""}
                        </span>
                      )}
                      {!score && !game.notPlayed && game.date && (
                        <span className="block text-xs text-fg-muted">{describeArrangement(game.date, game.startTime, game.court)}</span>
                      )}
                    </span>
                    <ResultStatusBadge
                      status={game.score ? (game.score.retired ? "retirement" : "played") : game.notPlayed ? "void" : "pending"}
                    />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        <div className="flex flex-col text-sm">
          <p className="text-fg-muted">
            Stage {Number(stage.number)} · play by <strong className="text-fg">{formatDate(stage.endDate)}</strong>
          </p>
          {/* A line of its own (owner, 2026-11-29): beside the deadline it broke in two on a phone. */}
          <p>
            <Link
              href={`/leagues/${league.leagueId}/availability`}
              className="inline-flex min-h-11 items-center font-medium text-accent underline"
            >
              Your availability
            </Link>
          </p>
        </div>
        <div className="flex gap-2">
          {/* One Game to score goes straight to its entry; with more, its Match screen, as the wireframe's doubles card does. */}
          {owed.length === 1 && (
            <ButtonLink href={`/games/${owed[0].gameId}/score`} className="flex-1">
              Enter score
            </ButtonLink>
          )}
          {owed.length > 1 && (
            <ButtonLink href={`/games/${owed[0].gameId}`} className="flex-1">
              Enter a score
            </ButtonLink>
          )}
          <ButtonLink href={`/leagues/${league.leagueId}`} variant="secondary" className={cx(owed.length === 0 && "flex-1")}>
            Ladder
          </ButtonLink>
        </div>
      </div>
    </Card>
  );
}

/**
 * The Games the Player stands in for (#11), on Home under the Leagues: in
 * Leagues they may not be in, so each opens its Match screen, never the
 * ladder. One still to score is theirs to enter, as in their own Leagues.
 */
export function StandingInGames({ games }: { games: StandingIn[] }) {
  const owed = owedStandingIn(games);
  return (
    <Card
      title="Standing in"
      aria-label="Standing in"
      aside={<Badge tone="accent">Sub</Badge>}
      className={cx(owed.length > 0 && "border-l-4 border-warning")}
    >
      <div className="flex flex-col gap-3">
        <ul aria-label="Games you're standing in for" className="divide-y divide-border text-sm">
          {games.map((game) => {
            const score = fromSide(game.score, game.yourSide);
            return (
              <li key={game.gameId}>
                <Link href={`/games/${game.gameId}`} className="flex min-h-11 items-center justify-between gap-2 py-2 hover:underline">
                  <span className="min-w-0 break-words">
                    For {game.subFor}: {game.partners.length > 0 && <>with {game.partners.join(" & ")} </>}v{" "}
                    <strong>{game.opponents.join(" & ")}</strong>
                    <span className="block text-xs text-fg-muted">
                      {game.leagueName} · play by {formatDate(game.stage.endDate)}
                    </span>
                    {score && (
                      <span className="block text-xs text-fg-muted">
                        {score.won ? "Won" : "Lost"} <span className="font-mono">{score.line}</span>
                        {score.retired ? " (retired)" : ""}
                      </span>
                    )}
                    {!score && !game.notPlayed && game.date && (
                      <span className="block text-xs text-fg-muted">{describeArrangement(game.date, game.startTime, game.court)}</span>
                    )}
                  </span>
                  <ResultStatusBadge
                    status={game.score ? (game.score.retired ? "retirement" : "played") : game.notPlayed ? "void" : "pending"}
                  />
                </Link>
              </li>
            );
          })}
        </ul>
        {owed.length === 1 && (
          <ButtonLink href={`/games/${owed[0].gameId}/score`} fullWidth>
            Enter score
          </ButtonLink>
        )}
        {owed.length > 1 && (
          <ButtonLink href={`/games/${owed[0].gameId}`} fullWidth>
            Enter a score
          </ButtonLink>
        )}
      </div>
    </Card>
  );
}
