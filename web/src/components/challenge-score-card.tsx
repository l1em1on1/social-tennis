import type { ReactNode } from "react";
import { ChallengeBadge } from "@/components/challenge-badge";
import { ScoreTable } from "@/components/score-table";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { HiddenFields } from "@/components/ui/hidden-fields";
import { Note } from "@/components/ui/note";
import { SubmitButton } from "@/components/ui/submit-button";
import { confirmChallengeScore } from "@/lib/actions/challenges";
import { canBeScored, setsOf, sidesOf, yoursToConfirm, type Challenge } from "@/lib/challenges";
import { formatInstant } from "@/lib/dates";
import { challengeWords } from "@/words/challenges";
import { confirmScoreWords, resultWords } from "@/words/game";

type Score = NonNullable<Challenge["score"]>;

export function ChallengeScoreCard({ challenge }: { challenge: Challenge }): ReactNode {
  const words = challengeWords.score;
  const { score } = challenge;
  if (!score) {
    return canBeScored(challenge) ? (
      <Card title={resultWords.none.title} aria-label={resultWords.none.title} aside={<ChallengeBadge challenge={challenge} />}>
        <p className="mb-4 text-sm">{words.none}</p>
        <ButtonLink href={`/challenges/${challenge.id}/score`} fullWidth>
          {resultWords.none.enter}
        </ButtonLink>
      </Card>
    ) : null;
  }

  const sides = sidesOf(challenge);
  return (
    <Card title={resultWords.score.title} aria-label={resultWords.score.title} aside={<ChallengeBadge challenge={challenge} />}>
      <ScoreTable sides={sides} sets={setsOf(challenge)} winner={score.winner} games={!challenge.scoreFormat} />
      <p className="mt-3 mb-4 text-sm text-fg-muted">
        {score.winner === null ? (
          words.level
        ) : (
          <>
            <strong className="text-fg">{sides[score.winner - 1]}</strong>{" "}
            {score.retired ? resultWords.score.wonEarly : resultWords.score.won}
          </>
        )}
        {" · "}
        {resultWords.score.enteredBy(enteredBy(challenge, score))}
      </p>
      <WhereItStands challenge={challenge} score={score} sides={sides} />
    </Card>
  );
}

const enteredBy = ({ players }: Challenge, { enteredById }: Score): string | null =>
  players.find((player) => player.playerId === enteredById)?.name ?? null;

/** Not a live region: it says how things stand when the page loads. */
function WhereItStands({ challenge, score, sides }: { challenge: Challenge; score: Score; sides: [string, string] }): ReactNode {
  const words = challengeWords.score;
  const { asked, waiting, queried } = confirmScoreWords;
  const until = score.answerBy && formatInstant(score.answerBy, challenge.timeZone);
  const entry = `/challenges/${challenge.id}/score`;
  if (score.status === "Approved") return <p className="text-sm text-fg-muted">{words.final}</p>;

  const confirming = yoursToConfirm(challenge);
  if (!confirming) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm text-fg-muted">
          {until ? waiting({ side: sides[2 - score.enteredSide], until }) : words.waitingQueried(sides[2 - score.enteredSide])}
        </p>
        <ButtonLink href={entry} variant="secondary" fullWidth>
          {resultWords.score.correct}
        </ButtonLink>
      </div>
    );
  }
  return (
    <Note compact tone="warning" label={until ? asked.label : queried.label}>
      <p className="font-semibold">{until ? asked.title : queried.title(enteredBy(challenge, score))}</p>
      <p>{until ? asked.deadline(until) : words.queriedHint}</p>
      <form action={confirmChallengeScore} className="mt-1">
        <HiddenFields fields={{ challengeId: challenge.id, playerId: confirming.playerId, version: String(score.version) }} />
        <SubmitButton fullWidth pendingLabel={confirmScoreWords.confirming}>
          {asked.confirm}
        </SubmitButton>
      </form>
      <ButtonLink href={entry} variant="secondary" fullWidth>
        {asked.query}
      </ButtonLink>
    </Note>
  );
}
