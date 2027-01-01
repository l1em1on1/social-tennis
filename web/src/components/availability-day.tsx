// For `AvailabilityForm` alone, so not an entry of its own ("use client").
import { availabilityWords as words } from "@/words/availability";
import { usualWeekWords } from "@/words/profiles";
import type { ReactNode } from "react";
import { TimesChoice } from "@/components/times-choice";
import type { components } from "@/lib/api/schema";
import { formatDay, formatShortDay } from "@/lib/dates";
import { describeWindow, windowProblem } from "@/lib/times";

type SavedDay = components["schemas"]["AvailabilityDay"];

/** Its choice and times as they change, for its summary line. */
export interface DayEdit {
  choice: SavedDay["times"];
  from: string | null;
  to: string | null;
}

const CHOICES = [
  { value: "Default", label: words.defaultTime },
  { value: "AnyTime", label: usualWeekWords.anyTime },
  { value: "Window", label: usualWeekWords.window },
];

const timesOf = (saved: SavedDay | undefined): DayEdit =>
  saved?.times === "Window"
    ? { choice: "Window", from: saved.from, to: saved.to }
    : { choice: saved?.times ?? "Default", from: null, to: null };

function describeTimes({ choice, from, to }: DayEdit, usual: string): string {
  if (choice === "Default") return usual;
  if (choice === "AnyTime") return words.any;
  const problem = windowProblem(from, to);
  if (problem) return problem === "order" ? words.backwards : words.pick;
  return describeWindow(from, to);
}

function UsualOrChanged({ usual }: { usual: boolean }): ReactNode {
  return (
    <span
      className={
        usual
          ? "rounded-full bg-surface-muted px-2 py-0.5 text-xs whitespace-nowrap text-fg-muted"
          : "rounded-full bg-ball px-2 py-0.5 text-xs whitespace-nowrap text-ball-fg"
      }
    >
      {usual ? words.usual : words.changed}
    </span>
  );
}

export function AvailabilityDayRow({
  date,
  saved,
  edit,
  usual,
  expanded,
  onExpand,
  onUnfold,
  onEdit,
}: {
  date: string;
  saved: SavedDay | undefined;
  /** Undefined until something in its row changes. */
  edit: DayEdit | undefined;
  /** The Player's usual times that weekday, in words. */
  usual: string;
  expanded: boolean;
  onExpand: () => void;
  /** Its times need a fix before the form can be saved. */
  onUnfold: () => void;
  onEdit: (edit: DayEdit) => void;
}): ReactNode {
  const savedTimes = timesOf(saved);
  const shown = edit ?? savedTimes;
  const long = formatDay(date);
  return (
    <li className="flex flex-col gap-2 py-3">
      <div className="flex min-w-0 items-center justify-between gap-3">
        <p className="min-w-0 text-sm">
          <span className="font-semibold tabular-nums">{formatShortDay(date)}</span>
          <span className="text-fg-muted"> · {describeTimes(shown, usual)}</span> <UsualOrChanged usual={shown.choice === "Default"} />
        </p>
        <button
          type="button"
          onClick={onExpand}
          aria-expanded={expanded}
          aria-controls={`times-${date}`}
          aria-label={expanded ? words.doneDay(long) : words.editDay(long)}
          className="min-h-11 shrink-0 px-1 text-sm font-semibold text-accent underline"
        >
          {expanded ? words.done : words.change}
        </button>
      </div>
      {/* Folded away but still in the form: its fields are sent either way. */}
      <div id={`times-${date}`} hidden={!expanded}>
        <TimesChoice
          key={`${saved?.times}|${saved?.from}|${saved?.to}`}
          name={`times-${date}`}
          label={long}
          options={CHOICES}
          choice={savedTimes.choice}
          from={savedTimes.from}
          to={savedTimes.to}
          onFix={onUnfold}
          onChange={(next) => onEdit({ ...next, choice: next.choice as DayEdit["choice"] })}
        />
      </div>
    </li>
  );
}
