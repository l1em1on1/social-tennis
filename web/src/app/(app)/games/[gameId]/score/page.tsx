import type { ReactNode } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { formatDate } from "@/lib/dates";
import { ScoreEntryForm, type ScoreEntryMode, type StartingScore } from "@/components/score-entry-form";
import type { components } from "@/lib/api/schema";
import { apiWithSession } from "@/lib/api/server";
import { operationsFor, scoreEntryMode, turnOf } from "@/lib/game";
import { isId } from "@/lib/ids";
import { describeScoreFormat } from "@/lib/league";
import { entryOf } from "@/lib/score";
import { getViewer } from "@/lib/viewer";
import { refuse } from "@/lib/writes";
import { PageColumn } from "@/components/shell/page-column";
import { scoreFormClosedNotices } from "../notices";
import { scoreFormNotices } from "./notices";
import { PageTitle } from "@/components/shell/page-title";
import { BackLink } from "@/components/ui/back-link";
import { Note } from "@/components/ui/note";
import { Versus } from "@/components/ui/versus";

export const metadata: Metadata = { title: "Score" };

const HEADINGS: Record<ScoreEntryMode, string> = {
  enter: "Enter score",
  correct: "Correct the score",
  override: "Override the score",
  record: "Record the score",
  query: "What score do you have?",
};

const startingFrom = ({ sets, playedOn, retired, winner }: components["schemas"]["ScoreSnapshot"]): StartingScore => ({
  sets: sets.map(entryOf),
  playedOn,
  retirementWinner: retired ? (winner as 1 | 2) : undefined,
});

/**
 * Anyone the API lets neither enter nor change the Score goes back to the Match
 * screen, which says why.
 */
export default async function ScorePage({ params, searchParams }: PageProps<"/games/[gameId]/score">): Promise<ReactNode> {
  const [viewer, api, { gameId }, query] = await Promise.all([getViewer(), apiWithSession(), params, searchParams]);
  const changed = scoreFormNotices.read(query);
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
  const acting = viewer.actingPlayer;
  const { score, stage } = game;
  const may = operationsFor(game, acting?.id);
  // A Manager who plays in it can still settle a query as its Manager.
  const settling = query.as === "manager" && score?.confirmation?.status === "Queried" && may.overrideScore === "permitted";
  const turn = turnOf(game, acting?.id);
  const mode = settling ? "override" : scoreEntryMode(may, turn);
  if (!mode) {
    const why = (score ? may.correctScore : may.enterScore) ?? may.recordScore;
    refuse(scoreFormClosedNotices.at(`/games/${gameId}`).on(409, why === "not-played" || why === "stage-closed" ? why : "not-in-game"));
  }

  const asPlayer = mode === "enter" || mode === "correct" || mode === "query";
  const sides = game.sides.map((side) => side.players.map((player) => player.name).join(" & ")) as [string, string];
  const version = mode === "query" ? score?.confirmation?.version : score?.version;
  const theirAnswer = turn === "Reconsider" && mode === "query" ? score?.confirmation : null;
  const initial = score
    ? { ...startingFrom(theirAnswer?.proposed ?? score), note: theirAnswer?.note ?? undefined }
    : // The agreed Date is when it was played, once it has come: a later one can't be entered yet.
      game.date && game.date <= game.today && game.date >= stage.startDate
      ? { playedOn: game.date }
      : undefined;
  return (
    <PageColumn>
      <BackLink href={`/games/${game.id}`}>Back to the game</BackLink>
      <div className="flex flex-col gap-1">
        <PageTitle>{HEADINGS[mode]}</PageTitle>
        <p className="break-words text-fg-muted">
          <Versus sides={[sides[0], sides[1]]} />
        </p>
        <p className="text-sm text-fg-muted">{describeScoreFormat(game.scoreFormat)}</p>
        {score && (
          <p className="text-sm text-fg-muted">
            {score.recordedByManager ? "Recorded by a manager" : `Entered by ${score.submittedBy ?? "a player"}`}, played{" "}
            {formatDate(score.playedOn)}.
          </p>
        )}
        {asPlayer && viewer.players.length > 1 && (
          <p className="text-sm text-fg-muted">
            You&apos;re {mode === "enter" ? "entering" : mode === "query" ? "answering" : "correcting"} it as {acting!.name}.
          </p>
        )}
      </div>
      {changed && (
        <Note tone="warning">
          <p>{changed.words}</p>
        </Note>
      )}
      <ScoreEntryForm
        key={version ?? "new"}
        gameId={game.id}
        mode={mode}
        playerId={asPlayer ? acting!.id : undefined}
        version={version}
        sides={sides}
        format={game.scoreFormat}
        stageStart={stage.startDate}
        today={game.today}
        initial={initial}
        changing={score ? startingFrom(score) : undefined}
        mayKeep={settling}
      />
    </PageColumn>
  );
}
