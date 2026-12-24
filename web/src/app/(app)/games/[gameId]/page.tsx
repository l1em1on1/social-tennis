import type { ReactNode } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { formatDate } from "@/lib/dates";
import { GameArrangement, describeArrangement } from "@/components/game-arrangement";
import { ResultStatusBadge } from "@/components/result-status-badge";
import { ScoreHistory } from "@/components/score-history";
import { ScoreTable } from "@/components/score-table";
import { SubstitutesCard, type NamedSub, type SubPlayer } from "@/components/substitutes-card";
import { TieMarkForm, markedOtherWay } from "@/components/tie-mark-form";
import { tieNotices } from "@/components/tie-mark-notices";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { ButtonStack } from "@/components/ui/button-stack";
import { ErrorState } from "@/components/ui/states";
import { Card } from "@/components/ui/card";
import { SubmitButton } from "@/components/ui/submit-button";
import { unvoidGame, voidGame } from "@/lib/actions/games";
import { apiWithSession } from "@/lib/api/server";
import { operationsFor, scoreEntryMode } from "@/lib/game";
import { isId } from "@/lib/ids";
import { describeManagers, describeScoreFormat } from "@/lib/league";
import { getViewer } from "@/lib/viewer";
import { PageColumn } from "@/components/shell/page-column";
import { GameNotice } from "./notices";
import { PageTitle } from "@/components/shell/page-title";
import { VersusTitle } from "@/components/ui/versus";

export const metadata: Metadata = { title: "Match" };

/**
 * One League Game: both Sides, its Score set by set once
 * entered, who entered it and every change since; until then, the deadline
 * and, for a Player in it, the way to enter it. A Player in it corrects it
 * while the Stage is open; a Manager overrides it at any time; after the
 * close, its Players see it locked. A Manager settles one nobody scored by
 * recording it or marking it not played, a mark they can undo. The League's
 * Players and Managers see it, and whoever plays it, a sub from outside the
 * League too; anyone else gets a 404. In Foursomes, once the Division's
 * scores leave Players level for a place that moves, its Players are asked
 * here who goes. A sub shows as "Sam Lee, sub for Alex Hart"; a regular of
 * the Game, or the League's manager, names or takes one out until it has a
 * score.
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
  const manager = game.canManage;
  const { score, stage } = game;
  const may = operationsFor(game, acting?.id);
  const entry = scoreEntryMode(may);
  // A side that has withdrawn: its Game isn't played. A score from before still goes in.
  // It names who left: in Foursomes, one Player of the pair, not their partner for this Game.
  // A sub on a withdrawn side plays for someone who left: the note names who left.
  const withdrawn = game.sides
    .map((side) =>
      side.players
        .filter((player) => player.withdrawn)
        .map((player) => player.subFor ?? player.name)
        .join(" & "),
    )
    .filter((names) => names !== "");
  const leaving = !score && !game.notPlayed && game.sides.some((side) => side.withdrawn);
  const stageName = `Stage ${stage.number}`;
  // Its own Players agree when to play it. Until they have, that's the main thing to do, and after it the score.
  const arranging = may.arrange === "permitted" && acting !== null ? game.availability : null;

  // Each Side's regulars: who plays there and isn't standing in, and whoever a sub plays for.
  const regulars = game.sides.flatMap((side) => [
    ...side.players
      .filter((player) => !player.subForPlayerId)
      .map((player) => ({ playerId: player.playerId, name: player.name, side: side.side, withdrawn: player.withdrawn })),
    ...game.substitutes
      .filter((sub) => sub.side === side.side)
      .map((sub) => ({
        playerId: sub.replacedPlayerId,
        name: sub.replaced,
        side: sub.side,
        withdrawn: side.players.some((player) => player.playerId === sub.substituteId && player.withdrawn),
      })),
  ]);
  // A manager acts for either Side, as no Player; a regular for their own Side, as the Acting Player.
  const yourSide = acting && onTeam ? regulars.find((regular) => regular.playerId === acting.id)?.side : undefined;
  const subActor = manager ? null : acting && yourSide !== undefined ? acting.id : undefined;
  const open = !score && !game.notPlayed && !stage.closed;
  const replaceable: SubPlayer[] =
    subActor === undefined || !game.canNameSubstitutes
      ? []
      : regulars
          .filter((regular) => !regular.withdrawn && (manager || regular.side === yourSide))
          .map(({ playerId, name }) => ({ playerId, name }));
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
  // A 409 from the candidates is a refusal (the Game was scored or its Stage closed since it was read): no subs card, not an
  // outage (GetSubstituteCandidates' remarks).
  if ((ladderRead && !ladderRead.data) || (candidatesRead && !candidatesRead.data && candidatesRead.response.status !== 409)) {
    throw new Error(`GET /leagues/${game.leagueId}/ladder or /games/${gameId}/…/substitute-candidates failed`);
  }
  const division = ladderRead?.data?.divisions.find((candidate) => candidate.number === game.division);
  const divisionNames = Object.fromEntries(
    (division?.competitors ?? []).map((competitor) => [competitor.teamId, competitor.players.map((player) => player.name).join(" & ")]),
  );
  const candidates = candidatesRead?.data?.candidates ?? null;
  const named: NamedSub[] = game.substitutes.map((sub) => ({
    replacedPlayerId: sub.replacedPlayerId,
    replaced: sub.replaced,
    substitute: sub.substitute,
    // Not gated on the League's setting: with subs turned off, one already named can still be taken out, as the
    // API allows.
    canRemove: open && subActor !== undefined && (manager || sub.side === yourSide),
  }));
  const yourSub = acting ? game.substitutes.find((sub) => sub.replacedPlayerId === acting.id) : undefined;
  // Standing in without a place on its Teams: the ladder may not be theirs to see.
  const standingIn = playing && !onTeam && !manager;

  return (
    <PageColumn>
      <div className="flex flex-col gap-1">
        <PageTitle>
          <VersusTitle sides={[sides[0], sides[1]]} />
        </PageTitle>
        <p className="text-fg-muted">
          {game.leagueName} · Division {game.division} · {stageName}
          {stage.closed ? " (closed)" : ""}
        </p>
        {/* Who runs its League, by name: never an email. */}
        <p className="text-sm text-fg-muted">{describeManagers(game.managers)}</p>
        {/* Who stands in, for everyone who sees the Game. */}
        {game.substitutes.length > 0 && (
          <ul aria-label="Subs" className="text-sm">
            {game.substitutes.map((sub) => (
              <li key={sub.replacedPlayerId} className="break-words">
                <Badge tone="accent">Sub</Badge> <strong>{sub.substitute}</strong>, sub for {sub.replaced}
              </li>
            ))}
          </ul>
        )}
      </div>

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

      {leaving && (
        <p role="note" className="rounded-md border border-border bg-surface-muted px-4 py-3 text-sm">
          {withdrawn.join(" and ")} left the league, so this game won&apos;t be played: a manager will mark it not played.
        </p>
      )}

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
        <p role="note" className="rounded-md border border-border bg-surface-muted px-4 py-3 text-sm">
          {describeArrangement(game.date, game.startTime, game.court)}
        </p>
      )}

      {score ? (
        <Card title="Score" aria-label="Score" aside={<ResultStatusBadge status={score.retired ? "retirement" : "played"} />}>
          <ScoreTable sides={sides} sets={score.sets} winner={score.winner} />
          <p className="mt-3 text-sm text-fg-muted">
            <strong className="text-fg">{sides[score.winner - 1]}</strong> won
            {score.retired ? " when the game stopped early" : ""} · played {formatDate(score.playedOn)} ·{" "}
            {score.recordedByManager
              ? `recorded by ${score.submittedBy ? `${score.submittedBy} (manager)` : "a manager"}`
              : `entered by ${score.submittedBy ?? "a player"}`}
          </p>
          <div className="mt-4 flex flex-col gap-2">
            {entry === "correct" ? (
              <ButtonLink href={`/games/${game.id}/score`} variant="secondary" fullWidth>
                Correct the score
              </ButtonLink>
            ) : entry === "override" ? (
              <>
                <ButtonLink href={`/games/${game.id}/score`} variant="secondary" fullWidth>
                  Override score (manager)
                </ButtonLink>
                {stage.closed && (
                  <p className="text-sm text-fg-muted">{stageName} is closed. An override is kept in the score&apos;s history.</p>
                )}
              </>
            ) : (
              may.correctScore === "stage-closed" && (
                <p role="note" className="rounded-md border border-border bg-surface-muted px-3 py-2 text-sm">
                  <strong>🔒 {stageName} is closed.</strong> This score can&apos;t be changed any more. If it&apos;s wrong, ask the manager
                  to fix it.
                </p>
              )
            )}
          </div>
        </Card>
      ) : game.notPlayed ? (
        <Card title="Not played" aria-label="Not played" aside={<ResultStatusBadge status="void" />}>
          <div className="flex flex-col gap-3">
            <p className="text-sm">A manager marked this game as not played, so it doesn&apos;t count for either side.</p>
            {may.undoNotPlayed === "permitted" && (
              <form action={unvoidGame}>
                <input type="hidden" name="gameId" value={game.id} />
                <SubmitButton variant="secondary" fullWidth pendingLabel="Undoing…">
                  Undo: it can still be played
                </SubmitButton>
              </form>
            )}
          </div>
        </Card>
      ) : (
        <Card
          title="No score yet"
          aria-label="No score yet"
          // "Score needed" is for whoever can enter it, not for others reading.
          aside={leaving ? <ResultStatusBadge status="withdrawn" /> : entry && <ResultStatusBadge status="pending" />}
        >
          <ButtonStack>
            {stage.closed ? (
              <p className="text-sm">{stageName} closed without a score for this game, so the manager sorts it out.</p>
            ) : leaving ? (
              <p className="text-sm">If it was played before they left, its score can still go in.</p>
            ) : (
              <p className="text-sm">
                Play it by <strong>{formatDate(stage.endDate)}</strong>. Whoever plays can enter the score.
              </p>
            )}
            {entry === "enter" ? (
              <ButtonLink
                href={`/games/${game.id}/score`}
                variant={leaving || (arranging && !game.date) ? "secondary" : "primary"}
                fullWidth
              >
                Enter score
              </ButtonLink>
            ) : entry === "record" ? (
              <ButtonLink href={`/games/${game.id}/score`} variant="secondary" fullWidth>
                Record the score (manager)
              </ButtonLink>
            ) : yourSub ? (
              // Not once the Stage has closed, when nobody enters it. The close refuses while a Game has no score.
              !stage.closed && (
                <p className="text-sm text-fg-muted">
                  {yourSub.substitute} is playing for {acting?.name} in this game, so they enter the score.
                </p>
              )
            ) : (
              acting &&
              !playing && (
                <p className="text-sm text-fg-muted">{acting.name} doesn&apos;t play in this game, so can&apos;t enter its score.</p>
              )
            )}
            {may.markNotPlayed === "permitted" && (
              <form action={voidGame} className="flex flex-col gap-2">
                <input type="hidden" name="gameId" value={game.id} />
                <SubmitButton variant="secondary" fullWidth pendingLabel="Marking…">
                  Mark not played (manager)
                </SubmitButton>
                <p className="text-xs text-fg-muted">
                  Then it doesn&apos;t count for either side. You can undo it while the Stage is open.
                </p>
              </form>
            )}
          </ButtonStack>
        </Card>
      )}

      {/* Subs: below the score, as most games need none. */}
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
        <Card title="History" aria-label="History">
          <ScoreHistory history={game.history} sides={sides} timeZone={game.timeZone} />
          <p className="mt-3 text-sm text-fg-muted">Every change stays here: who, when, and from what to what.</p>
        </Card>
      )}

      <Card title="Format">
        <p className="text-sm text-fg-muted">{describeScoreFormat(game.scoreFormat)}.</p>
      </Card>

      <div>
        {standingIn ? (
          <ButtonLink href="/" variant="secondary">
            Back to Home
          </ButtonLink>
        ) : (
          <ButtonLink href={`/leagues/${game.leagueId}`} variant="secondary">
            Back to the ladder
          </ButtonLink>
        )}
      </div>
    </PageColumn>
  );
}
