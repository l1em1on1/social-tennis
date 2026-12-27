import type { ReactNode } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GameArrangement, describeArrangement } from "@/components/game-arrangement";
import { ScoreHistory } from "@/components/score-history";
import { SubstitutesCard } from "@/components/substitutes-card";
import { TieMarkForm, markedOtherWay } from "@/components/tie-mark-form";
import { tieNotices } from "@/components/tie-mark-notices";
import { Badge } from "@/components/ui/badge";
import { ErrorState } from "@/components/ui/states";
import { Card } from "@/components/ui/card";
import { apiWithSession } from "@/lib/api/server";
import type { components } from "@/lib/api/schema";
import { operationsFor } from "@/lib/game";
import { isId } from "@/lib/ids";
import { describeManagers, describeScoreFormat } from "@/lib/league";
import { getViewer } from "@/lib/viewer";
import { PageColumn } from "@/components/shell/page-column";
import { GameNotice } from "./game-notice";
import { ResultCard } from "./result-card";
import { substitutionFor } from "./substitution";
import { PageTitle } from "@/components/shell/page-title";
import { BackLink } from "@/components/ui/back-link";
import { Note } from "@/components/ui/note";
import { VersusTitle } from "@/components/ui/versus";
import { gameWords, subWords } from "@/words/game";

export const metadata: Metadata = { title: gameWords.title };

type Game = components["schemas"]["GetGameResponse"];

/**
 * The League's Players and Managers see it, and whoever plays it, a sub from
 * outside the League too; anyone else gets a 404.
 */
export default async function MatchPage({ params, searchParams }: PageProps<"/games/[gameId]">): Promise<ReactNode> {
  const [viewer, api, { gameId }, query] = await Promise.all([getViewer(), apiWithSession(), params, searchParams]);
  const tieNotice = tieNotices.read(query);
  if (!isId(gameId)) {
    notFound();
  }

  const { data: game, response } = await api.GET("/games/{gameId}", { params: { path: { gameId } } });
  if (response.status === 404) {
    notFound();
  }
  if (!game) {
    throw new Error(`GET /games/${gameId} failed with ${response.status}`);
  }

  const sides = game.sides.map((side) => side.players.map((player) => player.name).join(" & ")) as [string, string];
  const acting = viewer.actingPlayer;
  const playing = acting ? game.yourPlayerIds.includes(acting.id) : false;
  // On one of its Teams, whether or not they play it: a Foursomes tie is the Division's four Players' to settle.
  const onTeam = acting ? game.yourRegularPlayerIds.includes(acting.id) : false;
  const { score, stage } = game;
  const may = operationsFor(game, acting?.id);
  // A side that has withdrawn: its Game isn't played. A score from before still goes in.
  const leaving = !score && !game.notPlayed && game.sides.some((side) => side.withdrawn);
  const stageName = gameWords.stage(stage.number);
  // Its own Players agree when to play it. Until they have, that's the main thing to do, and after it the score.
  const arranging = may.arrange === "permitted" && acting !== null ? game.availability : null;

  const { actor: subActor, replaceable, named } = substitutionFor(game, acting?.id);
  const [ladderRead, candidatesRead] = await Promise.all([
    // Foursomes: the ties this Game's Division leaves its Players to settle, asked here as the score lands.
    game.type === "Foursomes" && onTeam && !stage.closed
      ? api.GET("/leagues/{leagueId}/ladder", { params: { path: { leagueId: game.leagueId } } })
      : undefined,
    // Who could stand in, only for someone who may name one now: it lists the Club's members.
    replaceable.length === 0
      ? undefined
      : subActor
        ? api.GET("/games/{gameId}/players/{playerId}/substitute-candidates", { params: { path: { gameId, playerId: subActor } } })
        : api.GET("/games/{gameId}/substitute-candidates", { params: { path: { gameId } } }),
  ]);
  // A 409 from the candidates is a refusal (the Game was scored or its Stage closed since it was read): no subs card, not
  // an outage.
  if ((ladderRead && !ladderRead.data) || (candidatesRead && !candidatesRead.data && candidatesRead.response.status !== 409)) {
    throw new Error(`GET /leagues/${game.leagueId}/ladder or /games/${gameId}/…/substitute-candidates failed`);
  }
  const division = ladderRead?.data?.divisions.find((candidate) => candidate.number === game.division);
  const divisionNames = Object.fromEntries(
    (division?.competitors ?? []).map((competitor) => [competitor.teamId, competitor.players.map((player) => player.name).join(" & ")]),
  );
  const candidates = candidatesRead?.data?.candidates ?? null;
  // Standing in without a place on its Teams: the ladder may not be theirs to see.
  const standingIn = playing && !onTeam && !game.canManage;

  return (
    <PageColumn>
      <BackLink href={standingIn ? "/" : `/leagues/${game.leagueId}`}>
        {standingIn ? gameWords.back.toHome : gameWords.back.toLadder}
      </BackLink>
      <MatchHeading game={game} sides={sides} />

      <GameNotice query={query} stage={stageName} />
      {tieNotice && <ErrorState {...tieNotice.words} />}
      {acting &&
        division?.playersTies.map((playersTie) => (
          <TieMarkForm
            key={playersTie.place}
            leagueId={game.leagueId}
            playerId={acting.id}
            division={division.number}
            tie={playersTie}
            names={divisionNames}
            gameId={game.id}
            otherWay={markedOtherWay(playersTie, division.playersTies)}
          />
        ))}

      {leaving && <LeavingNote game={game} />}

      {/* Arranging it: its own Players, while it can be arranged; everyone else reads the agreed Date. */}
      {arranging && acting && (
        <GameArrangement
          gameId={game.id}
          leagueId={game.leagueId}
          playerId={acting.id}
          availability={arranging}
          date={game.date}
          startTime={game.startTime}
          court={game.court}
          dateSetBy={game.dateSetBy}
          stageStart={stage.startDate}
        />
      )}
      {!score && !game.notPlayed && !leaving && !playing && game.date && (
        <Note>
          <p>{describeArrangement(game.date, game.startTime, game.court)}</p>
        </Note>
      )}

      <ResultCard game={game} sides={sides} may={may} acting={acting} leaving={leaving} toArrange={arranging !== null && !game.date} />

      {candidates !== null || named.some((sub) => sub.canRemove) ? (
        <SubstitutesCard
          gameId={game.id}
          playerId={subActor ?? null}
          named={named.filter((sub) => sub.canRemove)}
          replaceable={replaceable}
          candidates={candidates}
        />
      ) : null}

      {game.history.length > 0 && (
        <Card title={gameWords.history.title} aria-label={gameWords.history.title}>
          <ScoreHistory history={game.history} sides={sides} timeZone={game.timeZone} />
          <p className="mt-3 text-sm text-fg-muted">{gameWords.history.hint}</p>
        </Card>
      )}

      <Card title={gameWords.format}>
        <p className="text-sm text-fg-muted">{describeScoreFormat(game.scoreFormat)}.</p>
      </Card>
    </PageColumn>
  );
}

function MatchHeading({ game, sides }: { game: Game; sides: [string, string] }): ReactNode {
  return (
    <div className="flex flex-col gap-1">
      <PageTitle>
        <VersusTitle sides={sides} />
      </PageTitle>
      <p className="text-fg-muted">
        {gameWords.where({ league: game.leagueName, division: game.division, stage: game.stage.number, closed: game.stage.closed })}
      </p>
      {/* Who runs its League, by name: never an email. */}
      <p className="text-sm text-fg-muted">{describeManagers(game.managers)}</p>
      {game.substitutes.length > 0 && (
        <ul aria-label={subWords.label} className="text-sm">
          {game.substitutes.map((sub) => (
            <li key={sub.replacedPlayerId} className="break-words">
              <Badge tone="accent">{subWords.badge}</Badge> <strong>{sub.substitute}</strong>, {subWords.subFor(sub.replaced)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * In Foursomes, one Player of the pair may have left, not their partner for this Game. A sub on a withdrawn side plays
 * for someone who left.
 */
function LeavingNote({ game }: { game: Game }): ReactNode {
  const left = game.sides
    .map((side) =>
      side.players
        .filter((player) => player.withdrawn)
        .map((player) => player.subFor ?? player.name)
        .join(" & "),
    )
    .filter((names) => names !== "");
  return (
    <Note>
      <p>{gameWords.leftTheLeague(left)}</p>
    </Note>
  );
}
