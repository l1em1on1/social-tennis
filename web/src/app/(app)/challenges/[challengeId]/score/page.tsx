import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ChallengeScoreForm, type ChallengeScoreMode } from "@/components/challenge-score-form";
import { PageColumn } from "@/components/shell/page-column";
import { PageTitle } from "@/components/shell/page-title";
import { BackLink } from "@/components/ui/back-link";
import { Versus } from "@/components/ui/versus";
import { canBeScored, isStillToPlay, sidesOf, yoursIn, yoursToConfirm } from "@/lib/challenges";
import { getViewer } from "@/lib/viewer";
import { refuse } from "@/lib/writes";
import { challengeNotices, challengeWords } from "@/words/challenges";
import { describeScoreFormat } from "@/words/league-setup";
import { scorePageWords } from "@/words/score-entry";
import { readChallenge } from "../challenge";

export const metadata: Metadata = { title: scorePageWords.title };

/** One that can't be scored goes back to its own page, which says why. */
export default async function ChallengeScorePage({ params }: PageProps<"/challenges/[challengeId]/score">): Promise<ReactNode> {
  const { challengeId } = await params;
  const [viewer, { challenge }] = await Promise.all([getViewer(), readChallenge(challengeId)]);
  const page = `/challenges/${challengeId}`;
  if (!canBeScored(challenge)) {
    refuse(
      challengeNotices
        .at(page)
        .on(409, challenge.score ? "game-scored" : isStillToPlay(challenge) ? "challenge-not-yet" : "challenge-over"),
    );
  }

  const confirming = yoursToConfirm(challenge);
  const mode: ChallengeScoreMode = !challenge.score ? "enter" : confirming ? "query" : "correct";
  const acting = confirming ?? yoursIn(challenge, viewer.actingPlayer?.id);
  return (
    <PageColumn>
      <BackLink href={page}>{challengeWords.score.back}</BackLink>
      <div className="flex flex-col gap-1">
        <PageTitle>{scorePageWords.heading[mode]}</PageTitle>
        <p className="break-words text-fg-muted">
          <Versus sides={sidesOf(challenge)} />
        </p>
        <p className="text-sm text-fg-muted">
          {challenge.scoreFormat ? describeScoreFormat(challenge.scoreFormat) : challengeWords.gamesWon}
        </p>
        {viewer.players.length > 1 && <p className="text-sm text-fg-muted">{scorePageWords.actingAs[mode](acting.name)}</p>}
      </div>
      <ChallengeScoreForm key={challenge.score?.version ?? "new"} challenge={challenge} playerId={acting.playerId} mode={mode} />
    </PageColumn>
  );
}
