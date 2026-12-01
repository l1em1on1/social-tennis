import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GameArrangement, describeArrangement } from "@/components/game-arrangement";
import { ResultStatusBadge } from "@/components/result-status-badge";
import { ScoreHistory } from "@/components/score-history";
import { ScoreTable } from "@/components/score-table";
import { SubstitutesCard, type NamedSub, type SubPlayer } from "@/components/substitutes-card";
import { TieMarkForm, markedOtherWay } from "@/components/tie-mark-form";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { ButtonStack } from "@/components/ui/button-stack";
import { ErrorState } from "@/components/ui/states";
import { Card } from "@/components/ui/card";
import { SubmitButton } from "@/components/ui/submit-button";
import { unvoidGame, voidGame } from "@/lib/actions";
import { apiWithSession } from "@/lib/api/server";
import { isId } from "@/lib/ids";
import { describeManagers, describeScoreFormat, formatDate } from "@/lib/league";
import { getViewer } from "@/lib/viewer";
import { PageColumn } from "@/components/shell/page-column";

export const metadata: Metadata = { title: "Match" };

/** What saving said, for the Match screen it lands on. */
const SAVED: Record<string, string> = {
  enter: "Score saved. Everyone in the league can see it now.",
  correct: "Correction saved: the score is as shown, and its history keeps every change.",
  override: "Override saved: the score is as shown, and its history keeps every change.",
  record: "Score recorded. The players in the game can still correct it while the Stage is open.",
  void: "Marked not played: the game counts for nothing.",
  unvoid: "No longer marked not played: the game can be scored again.",
  arranged: "Saved: everyone in the game can see when it's played.",
  "sub-named": "All set! The sub plays this game now: they arrange it and enter its score.",
  "sub-removed": "Done! The sub's out, and the regular player is back in for this game.",
};

/**
 * One League Game (#38, wireframe P3): both Sides, its Score set by set once
 * entered, who entered it and every change since; until then, the deadline
 * and, for a Player in it, the way to enter it. A Player in it corrects it
 * while the Stage is open; a Manager overrides it at any time; after the
 * close, its Players see it locked. A Manager settles one nobody scored by
 * recording it or marking it not played, and can undo that (#10). The League's Players and Managers see
 * it; anyone else gets a 404. In Foursomes (#14 part 3), a Player in it whose
 * score left the Division level for a place that moves is asked who goes.
 * A sub (#11) shows as "Sam Lee, sub for Alex Hart"; a regular of the Game, or
 * the League's manager, names or takes one out until it has a score.
 */
export default async function MatchPage({ params, searchParams }: PageProps<"/games/[gameId]">) {
  const [viewer, api, { gameId }, { saved, refused, tie }] = await Promise.all([getViewer(), apiWithSession(), params, searchParams]);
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
  // On one of its Teams, whether or not they play it (#11): a Foursomes tie is the Division's four Players' to settle.
  const onTeam = acting ? game.yourRegularPlayerIds.includes(acting.id) : false;
  const manager = game.canManage;
  const { score, stage } = game;
  // A side that has withdrawn (#21): its Game isn't played, so nobody arranges it. A score from before still goes in.
  // It names who left: in Foursomes, one Player of the pair, not their partner for this Game.
  // A sub on a withdrawn side (#11) plays for someone who left: the note names who left.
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
  const refusals: Record<string, string> = {
    "already-scored": "Someone entered this game's score first. Here it is.",
    "not-in-game": "Only the players in this game can enter its score.",
    "stage-closed": `${stageName} has closed, so its players can't change this game's score any more.`,
    "not-scored": "This game has no score to change yet.",
    "not-played": "A manager has marked this game as not played, so it takes no score.",
    "arrange-invalid": "That date isn't in this game's Stage or League, or the court note is too long.",
    "arrange-time": "Give a start time with the date.",
    "arrange-stage-closed": `${stageName} has closed, so this game isn't arranged any more.`,
    "arrange-not-in-game": "Only the players in this game can arrange it.",
    "arrange-not-played": "A manager has marked this game as not played, so it isn't arranged.",
    "arrange-already-scored": "This game has a score now: it's been played.",
    "sub-who": "Hmm, that didn't save. Pick who can't play, then save again.",
    "sub-pick": "Hmm, that didn't save. Pick who's playing from the list, then save again.",
    "sub-not-member": "Hmm, that didn't save. They're not a member of the club any more. Pick someone else.",
    "sub-already-in-game": "Hmm, that didn't save. They're already playing in this game. Pick someone else.",
    "sub-substitutes-off": "Hmm, that didn't save. The league's manager has turned subs off.",
    "sub-team-withdrawn": "Hmm, that didn't save. That team has left the league, so its games aren't played.",
    "sub-already-scored": "Hmm, that didn't save. This game has a score now, so who played it is settled.",
    "sub-stage-closed": `Hmm, that didn't save. ${stageName} has closed.`,
    "sub-not-played": "Hmm, that didn't save. A manager has marked this game as not played.",
    "sub-not-on-side": "Hmm, that didn't save. Only a player on that side, or the league's manager, can pick their sub.",
  };
  const savedMessage = typeof saved === "string" ? SAVED[saved] : undefined;

  // Foursomes (#14 part 3): the ties this Game's Division leaves its Players to settle, asked here as the score lands.
  const ladder =
    game.type === "Foursomes" && onTeam && !stage.closed
      ? (await api.GET("/leagues/{leagueId}/ladder", { params: { path: { leagueId: game.leagueId } } })).data
      : undefined;
  const division = ladder?.divisions.find((candidate) => Number(candidate.number) === Number(game.division));
  const divisionNames = Object.fromEntries(
    (division?.competitors ?? []).map((competitor) => [competitor.teamId, competitor.players.map((player) => player.name).join(" & ")]),
  );
  const refusal = typeof refused === "string" ? refusals[refused] : undefined;

  // Subs (#11). Each Side's regulars: who plays there and isn't standing in, and whoever a sub plays for.
  const regulars = game.sides.flatMap((side) => [
    ...side.players
      .filter((player) => !player.subForPlayerId)
      .map((player) => ({ playerId: player.playerId, name: player.name, side: Number(side.side), withdrawn: player.withdrawn })),
    ...game.substitutes
      .filter((sub) => Number(sub.side) === Number(side.side))
      .map((sub) => ({
        playerId: sub.replacedPlayerId,
        name: sub.replaced,
        side: Number(sub.side),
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
  // Who could stand in, only for someone who may name one now: it lists the Club's members.
  const candidates =
    replaceable.length > 0
      ? ((
          await api.GET("/games/{gameId}/substitute-candidates", {
            params: { path: { gameId }, query: subActor ? { playerId: subActor } : {} },
          })
        ).data?.candidates ?? null)
      : null;
  const named: NamedSub[] = game.substitutes.map((sub) => ({
    replacedPlayerId: sub.replacedPlayerId,
    replaced: sub.replaced,
    substitute: sub.substitute,
    canRemove: open && subActor !== undefined && (manager || Number(sub.side) === yourSide),
  }));
  const yourSub = acting ? game.substitutes.find((sub) => sub.replacedPlayerId === acting.id) : undefined;
  // Standing in (#11) without a place on its Teams: the ladder may not be theirs to see.
  const standingIn = playing && !onTeam && !manager;

  return (
    <PageColumn>
      <div className="flex flex-col gap-1">
        <h1 className="text-4xl leading-none font-black break-words">
          {sides[0]} v {sides[1]}
        </h1>
        <p className="text-fg-muted">
          {game.leagueName} · Division {game.division} · {stageName}
          {stage.closed ? " (closed)" : ""}
        </p>
        {/* Who runs its League (#220), by name: never an email. */}
        <p className="text-sm text-fg-muted">{describeManagers(game.managers)}</p>
        {/* Who stands in (#11), for everyone who sees the Game. */}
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

      {savedMessage && (
        <p role="status" className="rounded-md border border-success bg-success-muted px-4 py-3 text-sm">
          {savedMessage}
        </p>
      )}
      {refusal && (
        <p role="status" className="rounded-md border border-border bg-surface-muted px-4 py-3 text-sm">
          {refusal}
        </p>
      )}
      {tie === "changed" && (
        <ErrorState title="That didn't save" description="The tie changed meanwhile, or the Stage closed. This is how it stands now." />
      )}
      {tie === "pick" && <ErrorState title="Nothing saved" description="Pick who goes, then save." />}
      {tie === "invalid" && (
        <ErrorState title="Nothing saved" description="Pick one of the players level there, and not one already going the other way." />
      )}
      {acting &&
        division?.playersTies.map((playersTie) => (
          <TieMarkForm
            key={playersTie.place}
            leagueId={game.leagueId}
            playerId={acting.id}
            division={Number(division.number)}
            tie={playersTie}
            names={divisionNames}
            gameId={game.id}
            otherWay={markedOtherWay(playersTie, division.playersTies)}
          />
        ))}

      {leaving && (
        <p role="note" className="rounded-md border border-border bg-surface-muted px-4 py-3 text-sm">
          <Badge>Withdrawn</Badge> {withdrawn.join(" and ")} left the league, so this game won&apos;t be played: a manager marks it not
          played. If it was played before, its score can still go in.
        </p>
      )}

      {/* Arranging it (#9): its own Players, while it has no score; everyone else reads the agreed Date. */}
      {!score && !game.notPlayed && !leaving && acting && playing && game.availability && (
        <GameArrangement
          gameId={game.id}
          leagueId={game.leagueId}
          playerId={acting.id}
          availability={game.availability}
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
          <ScoreTable sides={sides} sets={score.sets} winner={Number(score.winner)} />
          <p className="mt-3 text-sm text-fg-muted">
            <strong className="text-fg">{sides[Number(score.winner) - 1]}</strong> won
            {score.retired ? " when the game stopped early" : ""} · played {formatDate(score.playedOn)} ·{" "}
            {score.recordedByManager
              ? `recorded by ${score.submittedBy ? `${score.submittedBy} (manager)` : "a manager"}`
              : `entered by ${score.submittedBy ?? "a player"}`}
          </p>
          <div className="mt-4 flex flex-col gap-2">
            {playing && !stage.closed ? (
              <ButtonLink href={`/games/${game.id}/score`} variant="secondary" fullWidth>
                Correct the score
              </ButtonLink>
            ) : manager ? (
              <>
                <ButtonLink href={`/games/${game.id}/score`} variant="secondary" fullWidth>
                  Override score (manager)
                </ButtonLink>
                {stage.closed && (
                  <p className="text-sm text-fg-muted">{stageName} is closed. An override is kept in the score&apos;s history.</p>
                )}
              </>
            ) : (
              playing && (
                <p role="note" className="rounded-md border border-border bg-surface-muted px-3 py-2 text-sm">
                  <strong>🔒 {stageName} is closed.</strong> This score can&apos;t be changed any more. If it&apos;s wrong, ask the manager
                  to override it.
                </p>
              )
            )}
          </div>
        </Card>
      ) : game.notPlayed ? (
        <Card title="Not played" aria-label="Not played" aside={<ResultStatusBadge status="void" />}>
          <div className="flex flex-col gap-3">
            <p className="text-sm">A manager marked this game as not played: it counts for nothing, for either side.</p>
            {manager && !stage.closed && (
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
        <Card title="No score yet" aria-label="No score yet" aside={<ResultStatusBadge status="pending" />}>
          <ButtonStack>
            {stage.closed ? (
              <p className="text-sm">{stageName} has closed without a score for this game: the manager settles it.</p>
            ) : (
              <p className="text-sm">
                Play by <strong>{formatDate(stage.endDate)}</strong>. Anyone who plays in it can enter the score.
              </p>
            )}
            {playing && !stage.closed ? (
              <ButtonLink href={`/games/${game.id}/score`} fullWidth>
                Enter score
              </ButtonLink>
            ) : manager && !stage.closed ? (
              <ButtonLink href={`/games/${game.id}/score`} variant="secondary" fullWidth>
                Record the score (manager)
              </ButtonLink>
            ) : yourSub ? (
              // Not once the Stage has closed, when nobody enters it (#297 review). The close refuses while a Game has no score.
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
            {manager && !stage.closed && (
              <form action={voidGame} className="flex flex-col gap-2">
                <input type="hidden" name="gameId" value={game.id} />
                <SubmitButton variant="secondary" fullWidth pendingLabel="Marking…">
                  Mark not played (manager)
                </SubmitButton>
                <p className="text-xs text-fg-muted">
                  It then counts for nothing, for either side. You can undo it while the Stage is open.
                </p>
              </form>
            )}
          </ButtonStack>
        </Card>
      )}

      {/* Subs (#11): below the score, as most games need none. */}
      {(replaceable.length > 0 && candidates !== null) || named.some((sub) => sub.canRemove) ? (
        <SubstitutesCard
          gameId={game.id}
          playerId={subActor ?? null}
          named={named.filter((sub) => sub.canRemove)}
          replaceable={candidates !== null ? replaceable : []}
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
