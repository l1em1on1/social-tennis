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
  const { confirmation } = score;
  const turn = turnOf(game, may, acting?.id);
  const entry = scoreEntryMode(may, turn);
  const settling = confirmation?.status === "Queried" && may.overrideScore === "permitted";
  const stageName = `Stage ${game.stage.number}`;
  return (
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
            Settle the score (manager)
          </ButtonLink>
        )}
        {entry === "correct" ? (
          <ButtonLink href={`/games/${game.id}/score`} variant="secondary" fullWidth>
            Correct the score
          </ButtonLink>
        ) : entry === "override" && !settling ? (
          <>
            <ButtonLink href={`/games/${game.id}/score`} variant="secondary" fullWidth>
              Override score (manager)
            </ButtonLink>
            {game.stage.closed && (
              <p className="text-sm text-fg-muted">{stageName} is closed. An override is kept in the score&apos;s history.</p>
            )}
          </>
        ) : (
          may.correctScore === "stage-closed" && (
            <Note compact>
              <p>
                <strong>🔒 {stageName} is closed.</strong> This score can&apos;t be changed any more. If it&apos;s wrong, ask the manager to
                fix it.
              </p>
            </Note>
          )
        )}
      </div>
    </Card>
  );
}

function NotPlayedCard({ gameId, canUndo }: { gameId: string; canUndo: boolean }): ReactNode {
  return (
    <Card title="Not played" aria-label="Not played" aside={<ResultStatusBadge status="void" />}>
      <div className="flex flex-col gap-3">
        <p className="text-sm">A manager marked this game as not played, so it doesn&apos;t count for either side.</p>
        {canUndo && (
          <form action={unvoidGame}>
            <input type="hidden" name="gameId" value={gameId} />
            <SubmitButton variant="secondary" fullWidth pendingLabel="Undoing…">
              Undo: it can still be played
            </SubmitButton>
          </form>
        )}
      </div>
    </Card>
  );
}

function NoScoreCard({ game, may, acting, leaving, toArrange }: ResultCardProps): ReactNode {
  const { stage } = game;
  const entry = scoreEntryMode(may);
  const stageName = `Stage ${stage.number}`;
  return (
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
        <EnterScore game={game} entry={entry} acting={acting} secondary={leaving || toArrange} />
        {may.markNotPlayed === "permitted" && (
          <form action={voidGame} className="flex flex-col gap-2">
            <input type="hidden" name="gameId" value={game.id} />
            <SubmitButton variant="secondary" fullWidth pendingLabel="Marking…">
              Mark not played (manager)
            </SubmitButton>
            <p className="text-xs text-fg-muted">Then it doesn&apos;t count for either side. You can undo it while the Stage is open.</p>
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
  if (entry === "enter") {
    return (
      <ButtonLink href={`/games/${game.id}/score`} variant={secondary ? "secondary" : "primary"} fullWidth>
        Enter score
      </ButtonLink>
    );
  }
  if (entry === "record") {
    return (
      <ButtonLink href={`/games/${game.id}/score`} variant="secondary" fullWidth>
        Record the score (manager)
      </ButtonLink>
    );
  }
  if (!acting) return null;
  const yourSub = game.substitutes.find((sub) => sub.replacedPlayerId === acting.id);
  if (yourSub) {
    // Not once the Stage has closed, when nobody enters it. The close refuses while a Game has no score.
    return game.stage.closed ? null : (
      <p className="text-sm text-fg-muted">
        {yourSub.substitute} is playing for {acting.name} in this game, so they enter the score.
      </p>
    );
  }
  return game.yourPlayerIds.includes(acting.id) ? null : (
    <p className="text-sm text-fg-muted">{acting.name} doesn&apos;t play in this game, so can&apos;t enter its score.</p>
  );
}
