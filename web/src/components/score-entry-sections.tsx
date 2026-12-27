// For `ScoreEntryForm` alone, so not an entry of its own ("use client").
import type { ReactNode } from "react";
import { Field, Input } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { cx } from "@/lib/cx";
import { formatDate } from "@/lib/dates";
import type { ScoreSet, Side } from "@/lib/score";
import { scoreFormWords } from "@/words/score-entry";

export function SetFields({ sets }: { sets: ScoreSet[] }): ReactNode {
  return sets.map((set, index) => (
    <span key={index} hidden>
      <input type="hidden" name="first" value={set.first} />
      <input type="hidden" name="second" value={set.second} />
      <input type="hidden" name="firstTiebreak" value={set.firstTiebreak ?? ""} />
      <input type="hidden" name="secondTiebreak" value={set.secondTiebreak ?? ""} />
    </span>
  ));
}

export function DatePlayed({
  stageStart,
  today,
  playedOn,
  error,
  onChange,
}: {
  stageStart: string;
  today: string;
  playedOn: string;
  error: string | undefined;
  onChange: (day: string) => void;
}): ReactNode {
  return (
    <Field
      id="playedOn"
      label={scoreFormWords.playedOn.label}
      hint={scoreFormWords.playedOn.hint({ from: formatDate(stageStart), today: formatDate(today) })}
      error={error}
    >
      {(control) => (
        <Input
          {...control}
          type="date"
          name="playedOn"
          min={stageStart}
          max={today}
          value={playedOn}
          onChange={(event) => onChange(event.target.value)}
          required
        />
      )}
    </Field>
  );
}

export function Retirement({
  sides,
  retired,
  winner,
  onRetired,
  onWinner,
}: {
  sides: [string, string];
  retired: boolean;
  winner: Side | null;
  onRetired: (retired: boolean) => void;
  onWinner: (winner: Side) => void;
}): ReactNode {
  return (
    <section aria-label={scoreFormWords.retirement.label} className="flex flex-col gap-3 rounded-md border border-border bg-surface p-4">
      <label className="flex cursor-pointer items-start justify-between gap-3">
        <span>
          <span className="block font-semibold">{scoreFormWords.retirement.switch}</span>
          <span className="block text-sm text-fg-muted">{scoreFormWords.retirement.hint}</span>
        </span>
        <input
          type="checkbox"
          role="switch"
          className="mt-1 size-6 accent-accent"
          checked={retired}
          onChange={(event) => onRetired(event.target.checked)}
        />
      </label>
      {retired && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-medium">{scoreFormWords.retirement.whoWon}</legend>
          <div className="grid grid-cols-2 gap-2">
            {sides.map((name, side) => (
              <label
                key={side}
                className={cx(
                  "flex min-h-11 cursor-pointer items-center justify-center rounded-md border px-3 text-center font-semibold wrap-anywhere",
                  "has-checked:border-accent has-checked:bg-accent-muted has-checked:text-accent",
                  "has-focus-visible:outline-2 has-focus-visible:outline-accent",
                  "border-border-strong",
                )}
              >
                <input
                  type="radio"
                  name="retirementWinner"
                  value={side + 1}
                  className="sr-only"
                  checked={winner === side + 1}
                  onChange={() => onWinner((side + 1) as Side)}
                />
                {name}
              </label>
            ))}
          </div>
        </fieldset>
      )}
    </section>
  );
}

/** What's entered so far, whether it can be saved, and the button to. */
export function SaveScore({
  summary,
  verdict,
  complete,
  error,
  about,
  saveLabel,
  disabled,
}: {
  summary: string;
  verdict: string;
  /** A finished Score, and a new one if it must be. */
  complete: boolean;
  error: string | undefined;
  about: string | undefined;
  saveLabel: string;
  disabled: boolean;
}): ReactNode {
  return (
    <div className="flex flex-col gap-2 rounded-md border border-border bg-surface p-4">
      <p className="font-mono text-lg font-semibold" aria-label={scoreFormWords.soFar}>
        {summary || "—"}
      </p>
      <p role="status" className={cx("text-sm", complete ? "font-semibold text-success" : "text-fg-muted")}>
        {verdict}
      </p>
      {error && <p className="text-sm font-medium text-danger">{error}</p>}
      {about && <p className="text-sm text-fg-muted">{about}</p>}
      <SubmitButton fullWidth pendingLabel={scoreFormWords.pending} disabled={disabled}>
        {saveLabel}
      </SubmitButton>
    </div>
  );
}
