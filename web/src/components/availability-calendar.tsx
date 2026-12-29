// For `AvailabilityForm` alone, so not an entry of its own ("use client").
import { availabilityWords as words } from "@/words/availability";
import type { ReactNode } from "react";
import { asDate, formatDay, formatMonth } from "@/lib/dates";
import { WEEKDAYS } from "@/lib/times";

const DAY_MS = 24 * 60 * 60 * 1000;

interface Month {
  name: string;
  days: string[];
}

const asDay = (date: Date): string => date.toISOString().slice(0, 10);

/** From 0, Monday first. */
export const weekdayIndex = (day: string): number => (asDate(day).getUTCDay() + 6) % 7;

function months(first: string, last: string): Month[] {
  const result: Month[] = [];
  for (let time = asDate(first).getTime(); time <= asDate(last).getTime(); time += DAY_MS) {
    const day = asDay(new Date(time));
    const name = formatMonth(day);
    if (result.at(-1)?.name !== name) result.push({ name, days: [] });
    result.at(-1)!.days.push(day);
  }
  return result;
}

function MonthDays({
  month,
  picked,
  onToggle,
}: {
  month: Month;
  picked: ReadonlySet<string>;
  onToggle: (date: string, on: boolean) => void;
}): ReactNode {
  return (
    <fieldset className="flex min-w-0 flex-col gap-1">
      <legend className="mb-2 font-semibold">{month.name}</legend>
      <div aria-hidden="true" className="grid grid-cols-7 gap-1 text-center text-xs text-fg-muted">
        {words.initials.map((letter, index) => (
          <abbr key={WEEKDAYS[index]} title={WEEKDAYS[index]} className="no-underline">
            {letter}
          </abbr>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {/* Monday first: a month, or the calendar, starting later in the week leaves gaps before it. */}
        {Array.from({ length: weekdayIndex(month.days[0]) }, (_, gap) => (
          <span key={`gap-${gap}`} />
        ))}
        {month.days.map((date) => (
          <label
            key={date}
            className="flex h-11 min-w-0 cursor-pointer items-center justify-center rounded-md border border-border text-sm font-medium tabular-nums has-[:checked]:border-accent has-[:checked]:bg-accent has-[:checked]:text-accent-fg has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ball"
          >
            <input
              type="checkbox"
              name="dates"
              value={date}
              checked={picked.has(date)}
              onChange={(event) => onToggle(date, event.target.checked)}
              aria-label={formatDay(date)}
              className="sr-only"
            />
            {asDate(date).getUTCDate()}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Both days included. */
export function AvailabilityCalendar({
  first,
  last,
  picked,
  onToggle,
}: {
  first: string;
  last: string;
  picked: ReadonlySet<string>;
  onToggle: (date: string, on: boolean) => void;
}): ReactNode {
  return months(first, last).map((month) => <MonthDays key={month.name} month={month} picked={picked} onToggle={onToggle} />);
}
