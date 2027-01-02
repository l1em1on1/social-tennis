"use client";

import { useActionState, useState, type ReactNode } from "react";
import { DatePlayed, Retirement, SaveScore, SetFields } from "@/components/score-entry-sections";
import { DecidingSetToCome, SetCard } from "@/components/score-set";
import { Field, Input } from "@/components/ui/field";
import { ErrorState } from "@/components/ui/states";
import { submitScore, type SubmitScoreState } from "@/lib/actions/games";
import { keepEntries } from "@/lib/keep-entries";
import {
  checkScore,
  emptySet,
  formatSet,
  isMatchTiebreak,
  setsToSend,
  shownSets,
  type ScoreFormat,
  type SetEntry,
  type Side,
} from "@/lib/score";
import { describeFieldError } from "@/words/field-errors";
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

const threeSets = (score?: StartingScore): SetEntry[] => [0, 1, 2].map((index) => score?.sets?.[index] ?? emptySet());

/** To tell a change from none. */
const entryKey = (format: ScoreFormat, entries: SetEntry[], playedOn: string, retirementWinner: Side | null): string =>
  JSON.stringify({ sets: setsToSend(format, entries), playedOn, retirementWinner });

function describeVerdict({
  mode,
  sides,
  retired,
  needsWinner,
  unchanged,
  check,
}: {
  mode: ScoreEntryMode;
  sides: [string, string];
  retired: boolean;
  needsWinner: boolean;
  unchanged: boolean;
  check: ReturnType<typeof checkScore>;
}): string {
  const words = scoreFormWords.verdict;
  if (needsWinner) return words.needsWinner;
  if (unchanged) return words.unchanged[mode === "query" || mode === "override" ? mode : "correct"];
  if (!check.ok) return describeFieldError(check.error);
  const winner = sides[check.winner - 1];
  return retired ? words.winsByRetirement(winner) : words.wins(winner);
}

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
  const [entries, setEntries] = useState<SetEntry[]>(() => threeSets(initial));
  const [playedOn, setPlayedOn] = useState(initial?.playedOn ?? today);
  const [retired, setRetired] = useState(initial?.retirementWinner !== undefined);
  const [retirementWinner, setRetirementWinner] = useState<Side | null>(initial?.retirementWinner ?? null);
  // Controlled: React resets an uncontrolled field when the action finishes, which would wipe it on a refusal.
  const [note, setNote] = useState(initial?.note ?? "");
  const standing =
    mode === "enter" || mode === "record"
      ? null
      : entryKey(format, threeSets(changing), changing?.playedOn ?? today, changing?.retirementWinner ?? null);

  const shown = shownSets(format, entries);
  const sets = setsToSend(format, entries);
  const check = checkScore(format, sets, retired ? retirementWinner : null);
  const same = standing === entryKey(format, entries, playedOn, retired ? retirementWinner : null);
  const keeping = same && mayKeep;
  const unchanged = same && !mayKeep;
  const saving = keeping ? "keep" : mode;
  const dateOk = playedOn >= stageStart && playedOn <= today;
  const summary = sets
    .map((set, index) => ({ set, index }))
    .filter(({ set }) => set.first > 0 || set.second > 0)
    .map(({ set, index }) => formatSet({ ...set, matchTiebreak: isMatchTiebreak(format, index) }))
    .join(" ");

  const change = (index: number, patch: Partial<SetEntry>): void =>
    setEntries((current) => current.map((entry, at) => (at === index ? { ...entry, ...patch } : entry)));

  const needsWinner = retired && retirementWinner === null;
  const complete = check.ok && !unchanged && !needsWinner;
  const errorOf = (field: string): string | undefined => state.errors[field]?.join(" ");
  const formError = errorOf("form");

  return (
    <form action={action} onReset={keepEntries} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="gameId" value={gameId} />
      <input type="hidden" name="mode" value={mode} />
      {keeping && <input type="hidden" name="keep" value="true" />}
      {playerId && <input type="hidden" name="playerId" value={playerId} />}
      {version !== undefined && <input type="hidden" name="version" value={version} />}
      <SetFields sets={sets} />

      {formError && <ErrorState {...didntSave(formError)} />}

      <DatePlayed
        stageStart={stageStart}
        today={today}
        playedOn={playedOn}
        error={errorOf("playedOn") ?? (dateOk ? undefined : scoreFormWords.playedOn.outside)}
        onChange={setPlayedOn}
      />

      {entries.slice(0, shown).map((entry, index) => (
        <SetCard
          key={index}
          index={index}
          format={format}
          sides={sides}
          entry={entry}
          serverError={errorOf(`sets[${index}]`)}
          onChange={(patch) => change(index, patch)}
        />
      ))}
      {format.setsPerGame === 3 && shown === 2 && <DecidingSetToCome format={format} />}

      <Retirement sides={sides} retired={retired} winner={retirementWinner} onRetired={setRetired} onWinner={setRetirementWinner} />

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
        summary={summary}
        verdict={describeVerdict({ mode, sides, retired, needsWinner, unchanged, check })}
        complete={complete}
        error={errorOf("sets") ?? errorOf("retirementWinner")}
        about={scoreFormWords.about[saving]}
        saveLabel={scoreFormWords.save[saving]}
        disabled={!complete || !dateOk}
      />
    </form>
  );
}
