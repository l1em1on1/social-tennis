// For the score forms alone, so not an entry of its own ("use client").
import type { ReactNode } from "react";
import { Retirement, SetFields } from "@/components/score-entry-sections";
import { DecidingSetToCome, SetCard } from "@/components/score-set";
import {
  checkScore,
  emptySet,
  formatSet,
  isMatchTiebreak,
  setsToSend,
  shownSets,
  type ScoreFormat,
  type ScoreSet,
  type SetEntry,
  type Side,
} from "@/lib/score";
import { describeFieldError } from "@/words/field-errors";
import { scoreFormWords } from "@/words/score-entry";

interface EnteredSets {
  /** Always three. */
  entries: SetEntry[];
  retired: boolean;
  /** Kept while `retired` is switched off. */
  winner: Side | null;
}

export const startSets = (score?: { sets?: SetEntry[]; retirementWinner?: Side }): EnteredSets => ({
  entries: [0, 1, 2].map((index) => score?.sets?.[index] ?? emptySet()),
  retired: score?.retirementWinner !== undefined,
  winner: score?.retirementWinner ?? null,
});

interface ReadSets {
  sets: ScoreSet[];
  retirementWinner: Side | null;
  /** As far as it has got, "6–4 3–6". */
  summary: string;
  complete: boolean;
  verdict: string;
}

/** What's entered, as it would be sent, and what it comes to. */
export function readSets(format: ScoreFormat, sides: [string, string], { entries, retired, winner }: EnteredSets): ReadSets {
  const words = scoreFormWords.verdict;
  const sets = setsToSend(format, entries);
  const retirementWinner = retired ? winner : null;
  const check = checkScore(format, sets, retirementWinner);
  const needsWinner = retired && winner === null;
  return {
    sets,
    retirementWinner,
    summary: sets
      .map((set, index) => ({ ...set, matchTiebreak: isMatchTiebreak(format, index) }))
      .filter((set) => set.first > 0 || set.second > 0)
      .map(formatSet)
      .join(" "),
    complete: check.ok && !needsWinner,
    verdict: needsWinner
      ? words.needsWinner
      : !check.ok
        ? describeFieldError(check.error)
        : retired
          ? words.winsByRetirement(sides[check.winner - 1])
          : words.wins(sides[check.winner - 1]),
  };
}

export function SetsEntry({
  format,
  sides,
  value,
  onChange,
  errorOf,
}: {
  format: ScoreFormat;
  sides: [string, string];
  value: EnteredSets;
  onChange: (value: EnteredSets) => void;
  errorOf: (field: string) => string | undefined;
}): ReactNode {
  const { entries, retired, winner } = value;
  const shown = shownSets(format, entries);
  return (
    <>
      <SetFields sets={setsToSend(format, entries)} />
      {entries.slice(0, shown).map((entry, index) => (
        <SetCard
          key={index}
          index={index}
          format={format}
          sides={sides}
          entry={entry}
          serverError={errorOf(`sets[${index}]`)}
          onChange={(patch) => onChange({ ...value, entries: entries.map((each, at) => (at === index ? { ...each, ...patch } : each)) })}
        />
      ))}
      {format.setsPerGame === 3 && shown === 2 && <DecidingSetToCome format={format} />}
      <Retirement
        sides={sides}
        retired={retired}
        winner={winner}
        onRetired={(stopped) => onChange({ ...value, retired: stopped })}
        onWinner={(side) => onChange({ ...value, winner: side })}
      />
    </>
  );
}
