"use client";

import { useState, useSyncExternalStore } from "react";
import { TimesChoice } from "@/components/times-choice";
import { SubmitButton } from "@/components/ui/submit-button";
import { saveAvailability } from "@/lib/actions";
import { firstPickableDay } from "@/lib/league";
import type { components } from "@/lib/api/schema";
import { WEEKDAYS, describeWindow, type Weekday } from "@/lib/times";

type AvailabilityDay = components["schemas"]["AvailabilityDay"];
type WeekdayTimes = components["schemas"]["WeekdayTimes"];
type DayTimes = AvailabilityDay["times"];

const DAY_MS = 24 * 60 * 60 * 1000;
const LETTERS = ["M", "T", "W", "T", "F", "S", "S"];

/** A calendar date as the API writes it, read in UTC so no zone moves it a day (ADR-0016). */
const asDate = (day: string) => new Date(`${day}T00:00:00Z`);
const asDay = (date: Date) => date.toISOString().slice(0, 10);
const say = (day: string, options: Intl.DateTimeFormatOptions) => asDate(day).toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });
const weekdayOf = (day: string): Weekday => WEEKDAYS[(asDate(day).getUTCDay() + 6) % 7];

/** Nothing to subscribe to: whether script runs never changes once it does. */
const subscribe = () => () => {};

/** The months from `first` to `last`, each with its days. */
function months(first: string, last: string): { name: string; days: string[] }[] {
  const result: { name: string; days: string[] }[] = [];
  for (let time = asDate(first).getTime(); time <= asDate(last).getTime(); time += DAY_MS) {
    const day = asDay(new Date(time));
    const name = say(day, { month: "long", year: "numeric" });
    if (result.at(-1)?.name !== name) result.push({ name, days: [] });
    result.at(-1)!.days.push(day);
  }
  return result;
}

const CHOICES = [
  { value: "Default", label: "Usual" },
  { value: "AnyTime", label: "Any time" },
  { value: "Window", label: "From – to" },
];

/**
 * The days a Player is free in their League's current Stage, and each one's
 * time (#9, #276; owner, 2026-11-29, prototype B). A calendar of tick boxes
 * picks the days, from today to the last the Stage takes, and shows only
 * those, each under its weekday; a day not ticked isn't free. Below, every
 * picked day is listed with its time: the Player's
 * default for its weekday, any time, or its own "From – to", behind
 * "Change". One save sends them all, replacing the last ones.
 *
 * With script the list follows the ticks as they're made. Without it, it
 * lists the days saved, each choice open, and a newly ticked day saves at
 * its default. Every listed day's fields stay in the form when its row is
 * folded away, so its own time is never lost; a day unticked is ignored,
 * whatever its row says (`saveAvailability`). Key it by the days saved, so
 * a save starts it afresh.
 */
export function AvailabilityForm({
  leagueId,
  playerId,
  firstDay,
  lastDay,
  today,
  days,
  defaults,
}: {
  leagueId: string;
  /** The Acting Player. */
  playerId: string;
  /** The Stage's first day. */
  firstDay: string;
  /** The last day the Stage takes (the API's `lastDay`). */
  lastDay: string;
  /** Today in the Club's time zone: the days before it can't be picked. */
  today: string;
  /** The days picked, with their times. */
  days: AvailabilityDay[];
  /** The Player's default times; a weekday not listed is any time. */
  defaults: WeekdayTimes[];
}) {
  const scripted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const saved = new Map(days.filter((day) => day.date >= today).map((day) => [day.date, day]));
  const [picked, setPicked] = useState(() => new Set(saved.keys()));
  const [open, setOpen] = useState<string | null>(null);
  // Each listed day's choice and times as they change, for its summary line. A day unticked forgets them: ticked
  // again, its row starts afresh from what was saved, and so does its summary.
  const [edits, setEdits] = useState(() => new Map<string, { choice: DayTimes; from: string; to: string }>());
  const defaultFor = (date: string) => {
    const time = defaults.find((day) => day.weekday === weekdayOf(date));
    return describeWindow(time?.from, time?.to);
  };
  const firstShown = firstPickableDay(today, firstDay);
  const listed = [...picked].filter((date) => date >= today).sort();

  const toggle = (date: string, on: boolean) => {
    setPicked((current) => {
      const next = new Set(current);
      if (on) next.add(date);
      else next.delete(date);
      return next;
    });
    if (!on) {
      setEdits((current) => {
        const next = new Map(current);
        next.delete(date);
        return next;
      });
    }
  };

  // A last Stage held up past the League's end has no day left to pick (#10): nothing to tick, so nothing to save.
  if (firstShown > lastDay) {
    return <p className="text-sm text-fg-muted">No days left to pick in this Stage.</p>;
  }

  return (
    <form action={saveAvailability} className="flex flex-col gap-6">
      <input type="hidden" name="leagueId" value={leagueId} />
      <input type="hidden" name="playerId" value={playerId} />
      {/* Only the days that can be picked (owner, 2026-11-29): from today, or the Stage's first day, to its last. */}
      {months(firstShown, lastDay).map((month) => (
        <fieldset key={month.name} className="flex min-w-0 flex-col gap-1">
          <legend className="mb-2 font-semibold">{month.name}</legend>
          <div aria-hidden="true" className="grid grid-cols-7 gap-1 text-center text-xs text-fg-muted">
            {LETTERS.map((letter, index) => (
              <abbr key={WEEKDAYS[index]} title={WEEKDAYS[index]} className="no-underline">
                {letter}
              </abbr>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {/* Monday first: a month, or the calendar, starting later in the week leaves gaps before it. */}
            {Array.from({ length: (asDate(month.days[0]).getUTCDay() + 6) % 7 }, (_, gap) => (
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
                  onChange={(event) => toggle(date, event.target.checked)}
                  aria-label={say(date, { weekday: "long", day: "numeric", month: "long" })}
                  className="sr-only"
                />
                {asDate(date).getUTCDate()}
              </label>
            ))}
          </div>
        </fieldset>
      ))}

      <section aria-labelledby="your-days" className="flex flex-col gap-2">
        <h2 id="your-days" className="text-lg font-semibold">
          Your days ({listed.length})
        </h2>
        {listed.length === 0 ? (
          <p className="text-sm text-fg-muted">None picked yet: tick the days you could play.</p>
        ) : (
          <ul aria-label="Your days" className="flex flex-col divide-y divide-border">
            {listed.map((date) => {
              const day = saved.get(date);
              const edit = edits.get(date);
              const choice = edit?.choice ?? day?.times ?? "Default";
              // The times being entered, else those saved; a window still being typed asks for its times.
              const from = edit ? edit.from : day?.times === "Window" ? day.from : null;
              const to = edit ? edit.to : day?.times === "Window" ? day.to : null;
              const time =
                choice === "Default"
                  ? defaultFor(date)
                  : choice === "AnyTime"
                    ? "any time"
                    : from && to
                      ? describeWindow(from, to)
                      : "pick your times";
              // Without script every row is open, so its choice can be changed.
              const expanded = !scripted || open === date;
              const long = say(date, { weekday: "long", day: "numeric", month: "long" });
              return (
                <li key={date} className="flex flex-col gap-2 py-3">
                  <div className="flex min-w-0 items-center justify-between gap-3">
                    <p className="min-w-0 text-sm">
                      <span className="font-semibold tabular-nums">{say(date, { weekday: "short", day: "numeric", month: "short" })}</span>
                      <span className="text-fg-muted"> · {time}</span>{" "}
                      <span
                        className={
                          choice === "Default"
                            ? "rounded-full bg-surface-muted px-2 py-0.5 text-xs whitespace-nowrap text-fg-muted"
                            : "rounded-full bg-ball px-2 py-0.5 text-xs whitespace-nowrap text-ball-fg"
                        }
                      >
                        {choice === "Default" ? "usual" : "changed"}
                      </span>
                    </p>
                    {scripted && (
                      <button
                        type="button"
                        onClick={() => setOpen(open === date ? null : date)}
                        aria-expanded={expanded}
                        aria-controls={`times-${date}`}
                        aria-label={`${expanded ? "Done with" : "Change"} ${long}`}
                        className="min-h-11 shrink-0 px-1 text-sm font-semibold text-accent underline"
                      >
                        {expanded ? "Done" : "Change"}
                      </button>
                    )}
                  </div>
                  {/* Folded away but still in the form: its fields are sent either way. */}
                  <div id={`times-${date}`} hidden={!expanded}>
                    <TimesChoice
                      key={`${day?.times}|${day?.from}|${day?.to}`}
                      name={`times-${date}`}
                      label={long}
                      options={CHOICES}
                      choice={day?.times ?? "Default"}
                      from={day?.times === "Window" ? day.from : null}
                      to={day?.times === "Window" ? day.to : null}
                      onChange={(next) =>
                        setEdits((current) => new Map(current).set(date, { ...next, choice: next.choice as DayTimes }))
                      }
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <SubmitButton fullWidth pendingLabel="Saving…">
        Save my days
      </SubmitButton>
    </form>
  );
}
