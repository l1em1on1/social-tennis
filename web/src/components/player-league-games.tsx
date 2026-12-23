import Link from "next/link";
import type { ReactNode } from "react";
import { describeArrangement } from "@/components/game-arrangement";
import { ResultStatusBadge } from "@/components/result-status-badge";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { LinkRow } from "@/components/ui/link-row";
import { Phrases } from "@/components/ui/phrases";
import { UnderVersus, Versus } from "@/components/ui/versus";
import type { components } from "@/lib/api/schema";
import { cx } from "@/lib/cx";
import { formatDate } from "@/lib/dates";
import { ordinal } from "@/lib/ordinal";
import { formatSets } from "@/lib/score";

type League = components["schemas"]["PlayerGamesLeague"];
type Game = components["schemas"]["PlayerGame"];
type StandingIn = components["schemas"]["StandingInGame"];

/** One of the Player's Games, with the League it's in: Home lists them across their Leagues. */
interface LeagueGame {
  league: League;
  game: Game;
}

/** The Games still owing the Player a Score: none, not marked not played, and not one a sub plays for them. */
export const owedGames = (games: Game[], playerId: string) =>
  games.filter((game) => !game.score && !game.notPlayed && !game.substitutes.some((sub) => sub.subForPlayerId === playerId));

/** The Games the Player stands in for still owing a Score: theirs to enter. */
export const owedStandingIn = (games: StandingIn[]) => games.filter((game) => !game.score && !game.notPlayed);

const over = (game: Game) => Boolean(game.score) || game.notPlayed;

const toArrange = (game: Game) => !game.date && !over(game);

/**
 * The Games still to play first, so the next one to play stays at the top: the soonest agreed date first, a Game with
 * no start time first on its day, as the Games the Player stands in for are. Then those over, played or marked not
 * played, by date, those with none last. Otherwise as listed: by League, then ladder order.
 */
function byDate({ game: a }: LeagueGame, { game: b }: LeagueGame) {
  if (over(a) !== over(b)) return Number(over(a)) - Number(over(b));
  if (!a.date || !b.date) return Number(!a.date) - Number(!b.date);
  return a.date.localeCompare(b.date) || (a.startTime ?? "").localeCompare(b.startTime ?? "");
}

/** "3rd of 5", or "=2nd of 5" where the tie-breaks don't separate them, marked as the ladder's Standings mark it ("=2"). */
const describeStanding = ({ rank, tied, of }: components["schemas"]["PlayerGamesStanding"]) =>
  `${tied ? "=" : ""}${ordinal(rank)} of ${of}`;

/** A Score from the side the Player plays: their games first, and whether they won. */
function fromSide(score: Game["score"], yourSide: Game["yourSide"]) {
  if (!score) return null;
  const side = yourSide === 1 ? 1 : 2;
  return { line: formatSets(score.sets, side), won: score.winner === side, retired: score.retired };
}

/**
 * A Game on Home, opening its Match screen: who's in it, then the lines about it (the children), and its result or,
 * still to play, when it's agreed for, and where its result stands.
 */
function GameRow({ game, title, children }: { game: Game | StandingIn; title: ReactNode; children: ReactNode }): ReactNode {
  const score = fromSide(game.score, game.yourSide);
  return (
    <LinkRow
      href={`/games/${game.gameId}`}
      title={title}
      aside={
        <ResultStatusBadge status={game.score ? (game.score.retired ? "retirement" : "played") : game.notPlayed ? "void" : "pending"} />
      }
    >
      <UnderVersus>
        {children}
        {score && (
          <p>
            {score.won ? "Won" : "Lost"} <span className="font-mono">{score.line}</span>
            {score.retired ? " (retired)" : ""}
          </p>
        )}
        {!score && !game.notPlayed && game.date && (
          <p>
            <Phrases>{describeArrangement(game.date, game.startTime, game.court)}</Phrases>
          </p>
        )}
      </UnderVersus>
    </LinkRow>
  );
}

/** One Game to score goes straight to its entry; with more, the first's Match screen. */
function ScoreButton({ owed }: { owed: { gameId: string }[] }) {
  if (owed.length === 0) return null;
  return owed.length === 1 ? (
    <ButtonLink href={`/games/${owed[0].gameId}/score`} fullWidth>
      Enter score
    </ButtonLink>
  ) : (
    <ButtonLink href={`/games/${owed[0].gameId}`} fullWidth>
      Enter a score
    </ButtonLink>
  );
}

/**
 * A League's Stage past its deadline and still open, above every card on Home ("held up"): what holds
 * it up, counted; the ladder names each. Not a live region: it says how things stand when the page loads.
 */
export function HeldUpNotice({ league }: { league: League }) {
  const { stage } = league;
  const unscored = league.unscoredGames;
  const ties = league.openTies;
  // Doubles Teams whose partner leaves at this close: the manager names each new partner.
  const partners = league.partnersLeaving ?? 0;
  return (
    <section
      aria-label={`${league.leagueName}: Stage held up`}
      className="flex flex-col gap-1 rounded-md border border-warning bg-warning-muted px-4 py-3 text-sm"
    >
      <p className="font-semibold">
        {league.leagueName}: Stage {stage.number} ended on {formatDate(stage.endDate)} and is held up
      </p>
      <p>
        {unscored > 0 || ties > 0 || partners > 0
          ? `${[
              unscored > 0 && `${unscored} ${unscored === 1 ? "game has" : "games have"} no score`,
              ties > 0 && `${ties} ${ties === 1 ? "tie decides" : "ties decide"} who moves`,
              partners > 0 && `${partners} ${partners === 1 ? "team needs" : "teams need"} a new partner`,
            ]
              .filter((reason): reason is string => Boolean(reason))
              // "A, and B", or "A, B, and C".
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
 * One League on Home: the Player's Division and where they stand in it so far, as the ladder ranks them,
 * and the deadline. Their Games are in Home's lists, with every League's.
 */
export function PlayerLeagueCard({ league }: { league: League }) {
  const { stage, standing } = league;
  const division = league.division ?? null;
  return (
    <Card
      title={league.leagueName}
      aria-label={league.leagueName}
      aside={
        division ? (
          <Badge tone="accent">
            Division {division}
            {standing && ` · ${describeStanding(standing)}`}
          </Badge>
        ) : (
          <Badge>Not on the ladder</Badge>
        )
      }
    >
      <div className="flex flex-col gap-3">
        {division === null && (
          <p className="text-sm text-fg-muted">You&apos;re not on the ladder this Stage. Ask the manager if that&apos;s a mistake.</p>
        )}
        <div className="flex flex-col text-sm">
          <p className="text-fg-muted">
            Stage {stage.number} · play by <strong className="text-fg">{formatDate(stage.endDate)}</strong>
          </p>
          {/* A line of its own: beside the deadline it breaks in two on a phone. */}
          <p>
            <Link
              href={`/leagues/${league.leagueId}/availability`}
              className="inline-flex min-h-11 items-center font-medium text-accent underline"
            >
              Your availability
            </Link>
          </p>
        </div>
        <ButtonLink href={`/leagues/${league.leagueId}`} variant="secondary" fullWidth>
          Ladder
        </ButtonLink>
      </div>
    </Card>
  );
}

/**
 * A list of the Player's Games across their Leagues, each naming its League. A card with Games owing a Score is the
 * loudest thing on the page: an amber edge, the "Score needed" badge, and a primary button to enter it.
 */
function GamesCard({ title, label, games, playerId }: { title: string; label: string; games: LeagueGame[]; playerId: string }): ReactNode {
  const owed = owedGames(
    games.map(({ game }) => game),
    playerId,
  );
  return (
    <Card title={title} aria-label={title} className={cx(owed.length > 0 && "border-l-4 border-warning")}>
      <div className="flex flex-col gap-3">
        <ul aria-label={label} className="divide-y divide-border text-sm">
          {games.map(({ league, game }) => (
            <GameRow
              key={game.gameId}
              game={game}
              title={
                <Versus
                  sides={[
                    game.partners.length > 0 && `With ${game.partners.join(" & ")}`,
                    <strong key="opponents">{game.opponents.join(" & ")}</strong>,
                  ]}
                />
              }
            >
              {/* Who stands in: for the Player themselves, said to them. */}
              {game.substitutes.map((sub) => (
                <p key={sub.subForPlayerId}>
                  {sub.subForPlayerId === playerId ? `${sub.name} is playing for you` : `${sub.name}, sub for ${sub.subFor}`}
                </p>
              ))}
              <p>{league.leagueName}</p>
            </GameRow>
          ))}
        </ul>
        <ScoreButton owed={owed} />
      </div>
    </Card>
  );
}

/**
 * The Player's Games this Stage on Home, across their Leagues, in two lists: those with an agreed date, the soonest
 * first, with those played; and those still to arrange. Each list shows only when it has a Game.
 */
export function PlayerGames({ leagues, playerId }: { leagues: League[]; playerId: string }) {
  const games = leagues.flatMap((league) => league.games.map((game) => ({ league, game })));
  const dated = games.filter(({ game }) => !toArrange(game)).sort(byDate);
  const stillToArrange = games.filter(({ game }) => toArrange(game));
  return (
    <>
      {dated.length > 0 && <GamesCard title="Your games" label="Your games by date" games={dated} playerId={playerId} />}
      {stillToArrange.length > 0 && (
        <GamesCard title="Still to arrange" label="Games still to arrange" games={stillToArrange} playerId={playerId} />
      )}
    </>
  );
}

/**
 * The Games the Player stands in for, on Home beside their own: in Leagues they may not be in, so each opens its
 * Match screen, never the ladder. One still to score is theirs to enter, as in their own Leagues.
 */
export function StandingInGames({ games }: { games: StandingIn[] }): ReactNode {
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
          {games.map((game) => (
            <GameRow
              key={game.gameId}
              game={game}
              title={
                <Versus
                  sides={[
                    game.partners.length > 0 && `With ${game.partners.join(" & ")}`,
                    <strong key="opponents">{game.opponents.join(" & ")}</strong>,
                  ]}
                />
              }
            >
              <p>For {game.subFor}</p>
              <p>
                <Phrases>{`${game.leagueName} · play by ${formatDate(game.stage.endDate)}`}</Phrases>
              </p>
            </GameRow>
          ))}
        </ul>
        <ScoreButton owed={owed} />
      </div>
    </Card>
  );
}
