"use client";

import type { ReactNode } from "react";
import { ChallengeBadge } from "@/components/challenge-badge";
import { ChallengeChangeForm } from "@/components/challenge-change-form";
import { ChallengeScoreCard } from "@/components/challenge-score-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ButtonRow } from "@/components/ui/button-stack";
import { Card } from "@/components/ui/card";
import { ConfirmSheet } from "@/components/ui/confirm-sheet";
import { HiddenFields } from "@/components/ui/hidden-fields";
import { SubmitButton } from "@/components/ui/submit-button";
import { acceptChallenge, cancelChallenge, declineChallenge } from "@/lib/actions/challenges";
import { canBeScored, describeWhen, isStillToPlay, yoursToAnswer, type Challenge } from "@/lib/challenges";
import { andList } from "@/lib/list";
import { challengeWords as words } from "@/words/challenges";
import { describeScoreFormat } from "@/words/league-setup";

function describeState({ state, players, endedById, score, date, today }: Challenge): string | null {
  const endedBy = players.find((player) => player.playerId === endedById)?.name ?? null;
  switch (state) {
    case "Waiting":
      return words.waitingFor(andList(players.filter((player) => !player.hasAccepted).map((player) => player.name)));
    case "On":
      // After that the score's card says what's next.
      return score || date < today ? null : words.on;
    case "Expired":
      return words.ended.Expired;
    case "Declined":
    case "Cancelled":
      return words.ended[state](endedBy);
  }
}

export function ChallengeDetails({
  challenge,
  playerId,
  lastDay,
}: {
  challenge: Challenge;
  /** Whichever of the User's Players acts in it. */
  playerId: string;
  lastDay: string;
}): ReactNode {
  const unanswered = yoursToAnswer(challenge);
  const toPlay = isStillToPlay(challenge);
  const standing = describeState(challenge);
  const showsScore = Boolean(challenge.score) || canBeScored(challenge);
  return (
    <>
      <Card title={words.players.title} aria-label={words.players.title} aside={!showsScore && <ChallengeBadge challenge={challenge} />}>
        <div className="flex flex-col gap-3 text-sm">
          <p className="text-base font-semibold">{describeWhen(challenge)}</p>
          {standing && <p>{standing}</p>}
          {challenge.state === "Waiting" && (
            <ul aria-label={words.players.title} className="divide-y divide-border border-y border-border">
              {challenge.players.map((player) => (
                <li key={player.playerId} className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0 break-words">{player.name}</span>
                  <Badge tone={player.hasAccepted ? "success" : "neutral"}>
                    {player.hasAccepted ? words.players.in : words.players.waiting}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
          <p className="text-fg-muted">
            {words.scoring}: {challenge.scoreFormat ? describeScoreFormat(challenge.scoreFormat) : words.gamesWon}
          </p>
          <p className="text-fg-muted">
            {words.kind[challenge.kind]}: {words.form.kindHint[challenge.kind]}
          </p>
        </div>
      </Card>

      <ChallengeScoreCard challenge={challenge} />

      {unanswered.length > 0 && (
        <Answer challengeId={challenge.id} playerId={unanswered[0].playerId} names={unanswered.map((player) => player.name)} />
      )}

      {toPlay && (
        <Card title={words.when.title} aria-label={words.when.title}>
          <ChallengeChangeForm
            key={[challenge.date, challenge.startTime, challenge.court].join("|")}
            challengeId={challenge.id}
            playerId={playerId}
            from={challenge}
            today={challenge.today}
            lastDay={lastDay}
          />
        </Card>
      )}

      {toPlay && unanswered.length === 0 && (
        <ConfirmSheet
          title={words.cancel.title}
          action={cancelChallenge}
          fields={{ challengeId: challenge.id, playerId }}
          confirm={words.cancel.confirm}
          trigger={(open, pending) => (
            <div>
              <Button variant="ghost" className="text-danger" aria-haspopup="dialog" aria-busy={pending} disabled={pending} onClick={open}>
                {words.cancel.open}
              </Button>
            </div>
          )}
        >
          {words.cancel.hint}
        </ConfirmSheet>
      )}
    </>
  );
}

/** One answer is for every Player of the User's still to say. */
function Answer({ challengeId, playerId, names }: { challengeId: string; playerId: string; names: string[] }): ReactNode {
  const fields = { challengeId, playerId };
  return (
    <Card title={words.answer.title} aria-label={words.answer.title}>
      {names.length > 1 && <p className="mb-3 text-sm text-fg-muted">{words.answer.both(andList(names))}</p>}
      <ButtonRow>
        <form action={acceptChallenge}>
          <HiddenFields fields={fields} />
          <SubmitButton pendingLabel={words.answer.saying}>{names.length > 1 ? words.answer.yes.both : words.answer.yes.one}</SubmitButton>
        </form>
        <ConfirmSheet
          title={words.answer.noTitle}
          action={declineChallenge}
          fields={fields}
          confirm={words.answer.noConfirm}
          trigger={(open, pending) => (
            <Button variant="ghost" aria-haspopup="dialog" aria-busy={pending} disabled={pending} onClick={open}>
              {words.answer.no}
            </Button>
          )}
        >
          {words.answer.noHint}
        </ConfirmSheet>
      </ButtonRow>
    </Card>
  );
}
