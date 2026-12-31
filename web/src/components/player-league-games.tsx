import { gameListWords as words } from "@/words/game-lists";
import { arrangeWords, resultWords, subWords } from "@/words/game";
import type { ReactNode } from "react";
import { describeArrangement } from "@/components/game-arrangement";
import { ResultStatusBadge, resultStatus } from "@/components/result-status-badge";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { LinkRow } from "@/components/ui/link-row";
import { TextLink } from "@/components/ui/text-link";
import { Note } from "@/components/ui/note";
import { Phrases } from "@/components/ui/phrases";
import { UnderVersus, Versus } from "@/components/ui/versus";
import type { components } from "@/lib/api/schema";
import { cx } from "@/lib/cx";
import { formatDate } from "@/lib/dates";
import { describeStanding } from "@/words/ordinal";
import { formatSets } from "@/lib/score";

type League = components["schemas"]["PlayerGamesLeague"];
type Game = components["schemas"]["PlayerGame"];
type StandingIn = components["schemas"]["StandingInGame"];

interface LeagueGame {
  league: League;
  game: Game;
}

/**
 * Played, marked not played, or left by someone in it, which a manager then
 * marks.
 */
const over = (game: Game | StandingIn): boolean => Boolean(game.score) || game.notPlayed || game.withdrawn;

/** Not one a sub plays for them. */
export const owedGames = (games: Game[], playerId: string): Game[] =>
  games.filter((game) => !over(game) && !game.substitutes.some((sub) => sub.subForPlayerId === playerId));

/** Not one their side queried: that waits for the others. */
const toConfirm = ({ turn }: Game | StandingIn): boolean => turn === "Answer" || turn === "Decide";

export const owedStandingIn = (games: StandingIn[]): StandingIn[] => games.filter((game) => !over(game));

/**
 * A Game with no start time is first on its day, as the Games the Player stands
 * in for are; those with no date last. Otherwise as listed: by League, then
 * ladder order.
 */
function byDate({ game: a }: LeagueGame, { game: b }: LeagueGame): number {
  if (!a.date || !b.date) return Number(!a.date) - Number(!b.date);
  return a.date.localeCompare(b.date) || (a.startTime ?? "").localeCompare(b.startTime ?? "");
}

/** Their games first. */
function fromSide(score: Game["score"], yourSide: Game["yourSide"]): { line: string; won: boolean; retired: boolean } | null {
  if (!score) return null;
  const side = yourSide === 1 ? 1 : 2;
  return { line: formatSets(score.sets, side), won: score.winner === side, retired: score.retired };
}

function GameRow({ game, children }: { game: Game | StandingIn; children: ReactNode }): ReactNode {
  const score = fromSide(game.score, game.yourSide);
  return (
    <LinkRow
      href={`/games/${game.gameId}`}
      title={
        <Versus
          sides={[
            game.partners.length > 0 && words.withPartners(game.partners),
            <strong key="opponents">{words.opponents(game.opponents)}</strong>,
          ]}
        />
      }
      aside={<ResultStatusBadge status={resultStatus(game)} />}
    >
      <UnderVersus>
        {children}
        {score && (
          <p>
            {score.won ? words.won : words.lost} <span className="font-mono">{score.line}</span>
            {score.retired ? words.retired : ""}
          </p>
        )}
        {!over(game) && game.date && (
          <p>
            <Phrases>{describeArrangement(game.date, game.startTime, game.court)}</Phrases>
          </p>
        )}
      </UnderVersus>
    </LinkRow>
  );
}

/** With more than one, it says whose Game it opens. */
function NextButton({ owed }: { owed: (Game | StandingIn)[] }): ReactNode {
  if (owed.length === 0) return null;
  const [{ gameId, date, opponents }] = owed;
  const which = owed.length > 1 ? words.against(opponents) : "";
  return (
    <ButtonLink href={date ? `/games/${gameId}/score` : `/games/${gameId}`} fullWidth>
      {date ? resultWords.none.enter : words.arrangeGame}
      {which}
    </ButtonLink>
  );
}

/** Not a live region: it says how things stand when the page loads. */
export function HeldUpNotice({ league }: { league: League }): ReactNode {
  const { stage } = league;
  const unscored = league.unscoredGames;
  const ties = league.openTies;
  // Doubles Teams whose partner leaves at this close: the manager names each new partner.
  const partners = league.partnersLeaving ?? 0;
  const queried = league.queriedScores;
  return (
    <Note tone="warning" label={words.heldUp(league.leagueName)}>
      <p className="font-semibold">{words.ended({ name: league.leagueName, stage: stage.number, date: formatDate(stage.endDate) })}</p>
      <p>{words.holdReasons({ unscored, queried, ties, partners })}</p>
      <TextLink href={`/leagues/${league.leagueId}`}>{words.waiting}</TextLink>
    </Note>
  );
}

export function PlayerLeagueCard({ league }: { league: League }): ReactNode {
  const { stage, standing } = league;
  const division = league.division ?? null;
  return (
    <Card
      title={league.leagueName}
      aria-label={league.leagueName}
      aside={
        division ? (
          <Badge tone="accent">
            {words.division(division)}
            {standing && ` · ${describeStanding(standing)}`}
          </Badge>
        ) : (
          <Badge>{words.offLadder}</Badge>
        )
      }
    >
      <div className="flex flex-col gap-3">
        {division === null && <p className="text-sm text-fg-muted">{words.offLadderHint}</p>}
        <div className="flex flex-col text-sm">
          <p className="text-fg-muted">
            {words.playBy(stage.number)} <strong className="text-fg">{formatDate(stage.endDate)}</strong>
          </p>
          {/* A line of its own: beside the deadline it breaks in two on a phone. */}
          <p>
            <TextLink href={`/leagues/${league.leagueId}/availability`}>{arrangeWords.yourAvailability}</TextLink>
          </p>
        </div>
        <ButtonLink href={`/leagues/${league.leagueId}`} variant="secondary" fullWidth>
          {words.ladder}
        </ButtonLink>
      </div>
    </Card>
  );
}

function GamesCard({
  title,
  label,
  games,
  playerId,
  waiting = false,
}: {
  title: string;
  label: string;
  games: LeagueGame[];
  playerId: string;
  /** On this Player, though none of them needs a Score. */
  waiting?: boolean;
}): ReactNode {
  const owed = owedGames(
    games.map(({ game }) => game),
    playerId,
  );
  return (
    <Card title={title} aria-label={title} className={cx((waiting || owed.length > 0) && "border-l-4 border-warning")}>
      <div className="flex flex-col gap-3">
        <ul aria-label={label} className="divide-y divide-border text-sm">
          {games.map(({ league, game }) => (
            <GameRow key={game.gameId} game={game}>
              {/* Who stands in: for the Player themselves, said to them. */}
              {game.substitutes.map((sub) => (
                <p key={sub.subForPlayerId}>
                  {sub.subForPlayerId === playerId
                    ? words.playingForYou(sub.name)
                    : words.substitute({ name: sub.name, replaced: sub.subFor })}
                </p>
              ))}
              <p>{league.leagueName}</p>
            </GameRow>
          ))}
        </ul>
        <NextButton owed={owed} />
      </div>
    </Card>
  );
}

export function PlayerGames({ leagues, playerId }: { leagues: League[]; playerId: string }): ReactNode {
  const games = leagues.flatMap((league) => league.games.map((game) => ({ league, game })));
  const toPlay = games.filter(({ game }) => !over(game) && game.date).sort(byDate);
  const toArrange = games.filter(({ game }) => !over(game) && !game.date);
  const confirming = games.filter(({ game }) => toConfirm(game)).sort(byDate);
  const results = games.filter(({ game }) => over(game) && !toConfirm(game)).sort(byDate);
  return (
    <>
      {confirming.length > 0 && <GamesCard {...words.confirm} games={confirming} playerId={playerId} waiting />}
      {toPlay.length > 0 && <GamesCard {...words.play} games={toPlay} playerId={playerId} />}
      {toArrange.length > 0 && <GamesCard {...words.arrange} games={toArrange} playerId={playerId} />}
      {results.length > 0 && <GamesCard {...words.results} games={results} playerId={playerId} />}
    </>
  );
}

/**
 * In Leagues they may not be in, so each opens its Match screen, never the
 * ladder.
 */
export function StandingInGames({ games }: { games: StandingIn[] }): ReactNode {
  const owed = owedStandingIn(games);
  return (
    <Card
      title={words.standingIn.title}
      aria-label={words.standingIn.title}
      aside={<Badge tone="accent">{subWords.badge}</Badge>}
      className={cx((owed.length > 0 || games.some(toConfirm)) && "border-l-4 border-warning")}
    >
      <div className="flex flex-col gap-3">
        <ul aria-label={words.standingIn.label} className="divide-y divide-border text-sm">
          {games.map((game) => (
            <GameRow key={game.gameId} game={game}>
              <p>{words.forPlayer(game.subFor)}</p>
              <p>
                <Phrases>{words.leagueDeadline({ league: game.leagueName, date: formatDate(game.stage.endDate) })}</Phrases>
              </p>
            </GameRow>
          ))}
        </ul>
        <NextButton owed={owed} />
      </div>
    </Card>
  );
}
