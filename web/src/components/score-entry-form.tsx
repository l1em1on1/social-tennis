"use client";

import { useActionState, useState, type ReactNode } from "react";
import { DatePlayed, SaveScore } from "@/components/score-entry-sections";
import { readSets, SetsEntry, startSets } from "@/components/sets-entry";
import { Field, Input } from "@/components/ui/field";
import { ErrorState } from "@/components/ui/states";
import { submitScore, type SubmitScoreState } from "@/lib/actions/games";
import { keepEntries } from "@/lib/keep-entries";
import type { ScoreFormat, SetEntry, Side } from "@/lib/score";
import { didntSave } from "@/words/writes";
import { scoreFormWords } from "@/words/score-entry";

export type ScoreEntryMode = "enter" | "correct" | "override" | "record" | "query";

export interface StartingScore {
  sets?: SetEntry[];
  playedOn?: string;
  retirementWinner?: Side;
}

export interface ScoreEntryFormProps {
  gameId: string;
  mode?: ScoreEntryMode;
  /** None for an override. */
  playerId?: string;
  /** The version a correction or an override is made from, or for a query the confirmation's (ADR-0018). */
  version?: number;
  /** Side 1's name, then Side 2's ("Una", "Ann & Bob"). */
  sides: [string, string];
  format: ScoreFormat;
  /** Where the Club is: the date played falls between the two. */
  stageStart: string;
  today: string;
  /** By default an empty Score played today. */
  initial?: StartingScore & { note?: string };
  /** The Score as it stands, which what's saved must differ from. By default the one the form starts with. */
  changing?: StartingScore;
  /** A Manager settling a query may keep the Score as it is. */
  mayKeep?: boolean;
}

/** `ScoreConfirmation.NoteMaxLength`, which the API holds to. */
const NOTE_MAX_LENGTH = 200;

/**
 * A finished tiebreak at 5–5 is saved as 6–5 to its winner. The hints are the
 * API's own rules (`lib/score.ts`); the API still decides, and anything it
 * refuses shows where it belongs.
 */
export function ScoreEntryForm({
  gameId,
  mode = "enter",
  playerId,
  version,
  sides,
  format,
  stageStart,
  today,
  initial,
  changing = initial,
  mayKeep = false,
}: ScoreEntryFormProps): ReactNode {
  const [state, action] = useActionState<SubmitScoreState, FormData>(submitScore, { errors: {} });
  const [score, setScore] = useState(() => startSets(initial));
  const [playedOn, setPlayedOn] = useState(initial?.playedOn ?? today);
  const [note, setNote] = useState(initial?.note ?? "");

  const entered = readSets(format, sides, score);
  /** To tell a change from none. */
  const keyOf = ({ sets, retirementWinner }: typeof entered, day: string): string => JSON.stringify({ sets, retirementWinner, day });
  const same =
    mode !== "enter" &&
    mode !== "record" &&
    entered.complete &&
    keyOf(entered, playedOn) === keyOf(readSets(format, sides, startSets(changing)), changing?.playedOn ?? today);
  const keeping = same && mayKeep;
  const unchanged = same && !mayKeep;
  const saving = keeping ? "keep" : mode;
  const dateOk = playedOn >= stageStart && playedOn <= today;
  const complete = entered.complete && !unchanged;
  const errorOf = (field: string): string | undefined => state.errors[field]?.join(" ");
  const formError = errorOf("form");

  return (
    <form action={action} onReset={keepEntries} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="gameId" value={gameId} />
      <input type="hidden" name="mode" value={mode} />
      {keeping && <input type="hidden" name="keep" value="true" />}
      {playerId && <input type="hidden" name="playerId" value={playerId} />}
      {version !== undefined && <input type="hidden" name="version" value={version} />}

      {formError && <ErrorState {...didntSave(formError)} />}

      <DatePlayed
        stageStart={stageStart}
        today={today}
        playedOn={playedOn}
        error={errorOf("playedOn") ?? (dateOk ? undefined : scoreFormWords.playedOn.outside)}
        onChange={setPlayedOn}
      />

      <SetsEntry format={format} sides={sides} value={score} onChange={setScore} errorOf={errorOf} />

      {mode === "query" && (
        <Field id="note" label={scoreFormWords.note} error={errorOf("note")}>
          {(control) => (
            <Input
              {...control}
              name="note"
              maxLength={NOTE_MAX_LENGTH}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              autoComplete="off"
            />
          )}
        </Field>
      )}

      <SaveScore
        summary={entered.summary}
        verdict={unchanged ? scoreFormWords.verdict.unchanged[mode === "query" || mode === "override" ? mode : "correct"] : entered.verdict}
        complete={complete}
        error={errorOf("sets") ?? errorOf("retirementWinner")}
        about={scoreFormWords.about[saving]}
        saveLabel={scoreFormWords.save[saving]}
        disabled={!complete || !dateOk}
      />
    </form>
  );
}
