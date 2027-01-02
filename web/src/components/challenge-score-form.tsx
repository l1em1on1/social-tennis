"use client";

import { useActionState, useState, type ReactNode } from "react";
import { SaveScore, SetFields } from "@/components/score-entry-sections";
import { readSets, SetsEntry, startSets } from "@/components/sets-entry";
import { HiddenFields } from "@/components/ui/hidden-fields";
import { ErrorState } from "@/components/ui/states";
import { Stepper } from "@/components/ui/stepper";
import { scoreChallenge } from "@/lib/actions/challenges";
import { sidesOf, type Challenge } from "@/lib/challenges";
import { keepEntries } from "@/lib/keep-entries";
import { entryOf, formatSet, type Side } from "@/lib/score";
import { challengeWords } from "@/words/challenges";
import { scoreFormWords } from "@/words/score-entry";
import { didntSave } from "@/words/writes";

/** The API's limit for games won. */
const MAX_GAMES = 99;

export type ChallengeScoreMode = "enter" | "correct" | "query";

export function ChallengeScoreForm({
  challenge: { id, score, scoreFormat: format, ...challenge },
  playerId,
  mode,
}: {
  challenge: Challenge;
  playerId: string;
  mode: ChallengeScoreMode;
}): ReactNode {
  const words = challengeWords.score;
  const sides = sidesOf(challenge);
  const standing =
    score && startSets({ sets: score.sets.map(entryOf), retirementWinner: score.retired ? (score.winner as Side) : undefined });
  const [state, action] = useActionState(scoreChallenge, { errors: {} });
  const [sets, setSets] = useState(() => standing ?? startSets());
  const [games, setGames] = useState(() => ({ first: score?.sets[0].first ?? 0, second: score?.sets[0].second ?? 0 }));
  const errorOf = (field: string): string | undefined => state.errors[field]?.join(" ");
  const formError = errorOf("form");

  const entered = format ? readSets(format, sides, sets) : readGames(games, sides);
  const sent = ({ sets, retirementWinner }: Pick<typeof entered, "sets" | "retirementWinner">): string =>
    JSON.stringify([sets, retirementWinner]);
  const unchanged =
    mode !== "enter" &&
    entered.complete &&
    standing !== null &&
    sent(entered) === sent(format ? readSets(format, sides, standing) : readGames(score!.sets[0], sides));

  return (
    <form action={action} onReset={keepEntries} className="flex flex-col gap-4" noValidate>
      <HiddenFields fields={{ challengeId: id, playerId, ...(score && { version: String(score.version) }) }} />
      {formError && <ErrorState {...didntSave(formError)} />}
      {format ? (
        <SetsEntry format={format} sides={sides} value={sets} onChange={setSets} errorOf={errorOf} />
      ) : (
        <section aria-label={words.games} className="flex flex-col gap-4 rounded-md border border-border bg-surface p-4">
          <SetFields sets={entered.sets} />
          <h2 className="text-base font-semibold">{words.games}</h2>
          {(["first", "second"] as const).map((side, index) => (
            <div key={side} className="flex items-center justify-between gap-3">
              <span className="min-w-0 font-medium break-words">{sides[index]}</span>
              <Stepper
                label={scoreFormWords.set.games({ set: words.games, side: sides[index] })}
                value={games[side]}
                max={MAX_GAMES}
                onChange={(won) => setGames({ ...games, [side]: won })}
              />
            </div>
          ))}
        </section>
      )}
      <SaveScore
        summary={entered.summary}
        verdict={unchanged ? scoreFormWords.verdict.unchanged[mode === "query" ? "query" : "correct"] : entered.verdict}
        complete={entered.complete && !unchanged}
        error={errorOf("sets") ?? errorOf("retirementWinner")}
        about={words.about[mode]}
        saveLabel={scoreFormWords.save[mode]}
        disabled={!entered.complete || unchanged}
      />
    </form>
  );
}

function readGames({ first, second }: { first: number; second: number }, sides: [string, string]): ReturnType<typeof readSets> {
  const set = { first, second, firstTiebreak: null, secondTiebreak: null };
  const played = first + second > 0;
  return {
    sets: [set],
    retirementWinner: null,
    summary: played ? formatSet({ ...set, matchTiebreak: false }) : "",
    complete: played,
    verdict: !played
      ? challengeWords.score.gamesToPlay
      : first === second
        ? challengeWords.score.level
        : scoreFormWords.verdict.wins(sides[first > second ? 0 : 1]),
  };
}
