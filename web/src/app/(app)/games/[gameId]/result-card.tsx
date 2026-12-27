import type { ReactNode } from "react";
import { ResultStatusBadge } from "@/components/result-status-badge";
import type { ScoreEntryMode } from "@/components/score-entry-form";
import { ScoreConfirmation } from "@/components/score-confirmation";
import { ScoreTable } from "@/components/score-table";
import { ButtonLink } from "@/components/ui/button";
import { ButtonStack } from "@/components/ui/button-stack";
import { Card } from "@/components/ui/card";
import { Note } from "@/components/ui/note";
import { SubmitButton } from "@/components/ui/submit-button";
import { unvoidGame, voidGame } from "@/lib/actions/games";
import type { components } from "@/lib/api/schema";
import { formatDate } from "@/lib/dates";
import { scoreEntryMode, turnOf } from "@/lib/game";
import { gameWords, resultWords } from "@/words/game";

type Game = components["schemas"]["GetGameResponse"];
type Operations = components["schemas"]["GameOperations"];

interface ResultCardProps {
  game: Game;
  sides: [string, string];
  may: Operations;
  acting: { id: string; name: string } | null;
  /** A side has withdrawn, so a Game with no Score isn't played. */
  leaving: boolean;
  /** Its Players have yet to agree when to play, which comes before the score. */
  toArrange: boolean;
}

export function ResultCard(props: ResultCardProps): ReactNode {
  const { game, may } = props;
  if (game.score) return <ScoreCard {...props} score={game.score} />;
  if (game.notPlayed) return <NotPlayedCard gameId={game.id} canUndo={may.undoNotPlayed === "permitted"} />;
  return <NoScoreCard {...props} />;
}

function ScoreCard({
  game,
  score,
  sides,
  may,
  acting,
}: Pick<ResultCardProps, "game" | "sides" | "may" | "acting"> & { score: NonNullable<Game["score"]> }): ReactNode {
  const words = resultWords.score;
  const { confirmation } = score;
  const turn = turnOf(game, acting?.id);
  const entry = scoreEntryMode(may, turn);
  const settling = confirmation?.status === "Queried" && may.overrideScore === "permitted";
  const stageName = gameWords.stage(game.stage.number);
  return (
    <Card title={words.title} aria-label={words.title} aside={<ResultStatusBadge status={score.retired ? "retirement" : "played"} />}>
      <ScoreTable sides={sides} sets={score.sets} winner={score.winner} />
      <p className="mt-3 text-sm text-fg-muted">
        <strong className="text-fg">{sides[score.winner - 1]}</strong> {score.retired ? words.wonEarly : words.won} ·{" "}
        {words.playedOn(formatDate(score.playedOn))} ·{" "}
        {score.recordedByManager ? words.recordedBy(score.submittedBy) : words.enteredBy(score.submittedBy)}
      </p>
      <div className="mt-4 flex flex-col gap-2">
        {confirmation && (
          <ScoreConfirmation
            gameId={game.id}
            confirmation={confirmation}
            turn={turn}
            playerId={acting?.id}
            sides={sides}
            timeZone={game.timeZone}
          />
        )}
        {settling && (
          <ButtonLink href={`/games/${game.id}/score?as=manager`} variant="secondary" fullWidth>
            {words.settle}
          </ButtonLink>
        )}
        {entry === "correct" ? (
          <ButtonLink href={`/games/${game.id}/score`} variant="secondary" fullWidth>
            {words.correct}
          </ButtonLink>
        ) : entry === "override" && !settling ? (
          <>
            <ButtonLink href={`/games/${game.id}/score`} variant="secondary" fullWidth>
              {words.override}
            </ButtonLink>
            {game.stage.closed && <p className="text-sm text-fg-muted">{words.overrideAfterClose(stageName)}</p>}
          </>
        ) : (
          may.correctScore === "stage-closed" && (
            <Note compact>
              <p>
                <strong>{words.closed(stageName)}</strong> {words.closedHint}
              </p>
            </Note>
          )
        )}
      </div>
    </Card>
  );
}

function NotPlayedCard({ gameId, canUndo }: { gameId: string; canUndo: boolean }): ReactNode {
  const words = resultWords.notPlayed;
  return (
    <Card title={words.title} aria-label={words.title} aside={<ResultStatusBadge status="void" />}>
      <div className="flex flex-col gap-3">
        <p className="text-sm">{words.hint}</p>
        {canUndo && (
          <form action={unvoidGame}>
            <input type="hidden" name="gameId" value={gameId} />
            <SubmitButton variant="secondary" fullWidth pendingLabel={words.undoing}>
              {words.undo}
            </SubmitButton>
          </form>
        )}
      </div>
    </Card>
  );
}

function NoScoreCard({ game, may, acting, leaving, toArrange }: ResultCardProps): ReactNode {
  const words = resultWords.none;
  const { stage } = game;
  const entry = scoreEntryMode(may);
  const stageName = gameWords.stage(stage.number);
  return (
    <Card
      title={words.title}
      aria-label={words.title}
      // "Score needed" is for whoever can enter it, not for others reading.
      aside={leaving ? <ResultStatusBadge status="withdrawn" /> : entry && <ResultStatusBadge status="pending" />}
    >
      <ButtonStack>
        {stage.closed ? (
          <p className="text-sm">{words.stageClosed(stageName)}</p>
        ) : leaving ? (
          <p className="text-sm">{words.leaving}</p>
        ) : (
          <p className="text-sm">
            {words.playBy} <strong>{formatDate(stage.endDate)}</strong>. {words.whoEnters}
          </p>
        )}
        <EnterScore game={game} entry={entry} acting={acting} secondary={leaving || toArrange} />
        {may.markNotPlayed === "permitted" && (
          <form action={voidGame} className="flex flex-col gap-2">
            <input type="hidden" name="gameId" value={game.id} />
            <SubmitButton variant="secondary" fullWidth pendingLabel={words.marking}>
              {words.markNotPlayed}
            </SubmitButton>
            <p className="text-xs text-fg-muted">{words.markHint}</p>
          </form>
        )}
      </ButtonStack>
    </Card>
  );
}

function EnterScore({
  game,
  entry,
  acting,
  secondary,
}: Pick<ResultCardProps, "game" | "acting"> & { entry: ScoreEntryMode | null; secondary: boolean }): ReactNode {
  const words = resultWords.none;
  if (entry === "enter") {
    return (
      <ButtonLink href={`/games/${game.id}/score`} variant={secondary ? "secondary" : "primary"} fullWidth>
        {words.enter}
      </ButtonLink>
    );
  }
  if (entry === "record") {
    return (
      <ButtonLink href={`/games/${game.id}/score`} variant="secondary" fullWidth>
        {words.record}
      </ButtonLink>
    );
  }
  if (!acting) return null;
  const yourSub = game.substitutes.find((sub) => sub.replacedPlayerId === acting.id);
  if (yourSub) {
    // Not once the Stage has closed, when nobody enters it. The close refuses while a Game has no score.
    return game.stage.closed ? null : (
      <p className="text-sm text-fg-muted">{words.subEnters({ substitute: yourSub.substitute, player: acting.name })}</p>
    );
  }
  return game.yourPlayerIds.includes(acting.id) ? null : <p className="text-sm text-fg-muted">{words.notTheirs(acting.name)}</p>;
}
