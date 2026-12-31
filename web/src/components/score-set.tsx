// For `ScoreEntryForm` alone, so not an entry of its own ("use client").
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Stepper } from "@/components/ui/stepper";
import { cx } from "@/lib/cx";
import { describeFieldError } from "@/words/field-errors";
import { atTiebreak, checkSet, formatSet, isMatchTiebreak, recordedSet, type ScoreFormat, type SetEntry } from "@/lib/score";
import { scoreFormWords } from "@/words/score-entry";

const MAX_POINTS = 30;

const setTitle = (format: ScoreFormat, index: number): string =>
  isMatchTiebreak(format, index)
    ? scoreFormWords.set.matchTiebreak
    : format.setsPerGame === 1
      ? scoreFormWords.set.only
      : scoreFormWords.set.numbered(index + 1);

function TiebreakPoints({
  title,
  sides,
  format,
  entry,
  onChange,
}: {
  title: string;
  sides: [string, string];
  format: ScoreFormat;
  entry: SetEntry;
  onChange: (patch: Partial<SetEntry>) => void;
}): ReactNode {
  return (
    <div className="flex flex-col gap-4 rounded-md bg-surface-muted p-3">
      <p className="flex items-center gap-2 text-sm font-medium">
        {scoreFormWords.tiebreak.title} <Badge tone="accent">{scoreFormWords.tiebreak.at(format.gamesPerSet - 1)}</Badge>
      </p>
      {sides.map((name, side) => (
        <div key={side} className="flex items-center justify-between gap-3">
          <span className="min-w-0 text-sm break-words">{name}</span>
          <Stepper
            label={scoreFormWords.tiebreak.points({ set: title, side: name })}
            value={side === 0 ? entry.firstPoints : entry.secondPoints}
            max={MAX_POINTS}
            onChange={(value) => onChange(side === 0 ? { firstPoints: value } : { secondPoints: value })}
          />
        </div>
      ))}
    </div>
  );
}

export function SetCard({
  index,
  format,
  sides,
  entry,
  serverError,
  onChange,
}: {
  index: number;
  format: ScoreFormat;
  sides: [string, string];
  entry: SetEntry;
  serverError: string | undefined;
  onChange: (patch: Partial<SetEntry>) => void;
}): ReactNode {
  const title = setTitle(format, index);
  const matchTiebreak = isMatchTiebreak(format, index);
  const recorded = recordedSet(format, entry, index);
  const result = checkSet(format, recorded, matchTiebreak);
  const untouched = recorded.first === 0 && recorded.second === 0 && recorded.firstTiebreak === null;
  const message = serverError ?? (untouched || result.state === "won" ? null : describeFieldError(result.error));
  const max = matchTiebreak ? MAX_POINTS : format.gamesPerSet;
  return (
    <section
      aria-label={title}
      className={cx(
        "flex flex-col gap-4 rounded-md border bg-surface p-4",
        result.state === "won" && !serverError
          ? "border-success"
          : result.state === "impossible" || serverError
            ? "border-danger"
            : "border-border",
      )}
    >
      <header className="flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold">{title}</h2>
        {matchTiebreak && result.state !== "won" && <Badge tone="info">{scoreFormWords.set.firstToTen}</Badge>}
        {result.state === "won" && <Badge tone="success">{formatSet({ ...recorded, matchTiebreak })}</Badge>}
      </header>
      {sides.map((name, side) => (
        <div key={side} className="flex items-center justify-between gap-3">
          <span className="min-w-0 font-medium break-words">{name}</span>
          <Stepper
            label={scoreFormWords.set.games({ set: title, side: name })}
            value={side === 0 ? entry.first : entry.second}
            max={max}
            onChange={(value) => onChange(side === 0 ? { first: value } : { second: value })}
          />
        </div>
      ))}
      {atTiebreak(format, entry, index) && <TiebreakPoints title={title} sides={sides} format={format} entry={entry} onChange={onChange} />}
      {message && (
        <p className={cx("text-sm", serverError || result.state === "impossible" ? "font-medium text-danger" : "text-fg-muted")}>
          {message}
        </p>
      )}
    </section>
  );
}

/** The third, until the first two are shared. */
export function DecidingSetToCome({ format }: { format: ScoreFormat }): ReactNode {
  return (
    <section
      aria-label={setTitle(format, 2)}
      className="flex items-center justify-between gap-3 rounded-md border border-dashed border-border p-4 text-fg-muted"
    >
      <h2 className="text-base font-semibold">{setTitle(format, 2)}</h2>
      <Badge>{scoreFormWords.set.decidingToCome}</Badge>
    </section>
  );
}
