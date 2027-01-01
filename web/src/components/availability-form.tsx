"use client";

import { availabilityWords as words } from "@/words/availability";
import { usualWeekWords } from "@/words/profiles";
import { useState, type ReactNode } from "react";
import { AvailabilityCalendar, weekdayIndex } from "@/components/availability-calendar";
import { AvailabilityDayRow, type DayEdit } from "@/components/availability-day";
import { keepEntries } from "@/components/times-choice";
import { SubmitButton } from "@/components/ui/submit-button";
import { saveAvailability } from "@/lib/actions/availability";
import { firstPickableDay } from "@/lib/league";
import type { components } from "@/lib/api/schema";
import { WEEKDAYS, describeWindow } from "@/lib/times";

type AvailabilityDay = components["schemas"]["AvailabilityDay"];
type WeekdayTimes = components["schemas"]["WeekdayTimes"];

/**
 * Every listed day's fields stay in the form when its row is folded away, so
 * its own time is never lost; a day unticked is ignored, whatever its row says
 * (`saveAvailability`). Key it by the days saved, so a save starts it afresh.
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
  playerId: string;
  firstDay: string;
  lastDay: string;
  /** In the Club's time zone. */
  today: string;
  days: AvailabilityDay[];
  /** A weekday not listed is any time. */
  defaults: WeekdayTimes[];
}): ReactNode {
  const saved = new Map(days.filter((day) => day.date >= today).map((day) => [day.date, day]));
  const [picked, setPicked] = useState(() => new Set(saved.keys()));
  const [open, setOpen] = useState<string | null>(null);
  // Each listed day's choice and times as they change, for its summary line. A day unticked forgets them: ticked
  // again, its row starts afresh from what was saved, and so does its summary.
  const [edits, setEdits] = useState(() => new Map<string, DayEdit>());
  const usualOn = (date: string): string => {
    const time = defaults.find((day) => day.weekday === WEEKDAYS[weekdayIndex(date)]);
    return describeWindow(time?.from, time?.to);
  };
  const firstShown = firstPickableDay(today, firstDay);
  const listed = [...picked].filter((date) => date >= today).sort();

  const toggle = (date: string, on: boolean): void => {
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

  // A last Stage held up past the League's end has no day left to pick: nothing to tick, so nothing to save.
  if (firstShown > lastDay) {
    return <p className="text-sm text-fg-muted">{words.none}</p>;
  }

  return (
    <form action={saveAvailability} onReset={keepEntries} className="flex flex-col gap-6">
      <input type="hidden" name="leagueId" value={leagueId} />
      <input type="hidden" name="playerId" value={playerId} />
      {/* Only the days that can be picked: from today, or the Stage's first day, to its last. */}
      <AvailabilityCalendar first={firstShown} last={lastDay} picked={picked} onToggle={toggle} />

      <section aria-labelledby="your-days" className="flex flex-col gap-2">
        <h2 id="your-days" className="text-lg font-semibold">
          {words.count(listed.length)}
        </h2>
        {listed.length === 0 ? (
          <p className="text-sm text-fg-muted">{words.empty}</p>
        ) : (
          <ul aria-label={words.days} className="flex flex-col divide-y divide-border">
            {listed.map((date) => (
              <AvailabilityDayRow
                key={date}
                date={date}
                saved={saved.get(date)}
                edit={edits.get(date)}
                usual={usualOn(date)}
                expanded={open === date}
                onExpand={() => setOpen(open === date ? null : date)}
                onUnfold={() => setOpen(date)}
                onEdit={(edit) => setEdits((current) => new Map(current).set(date, edit))}
              />
            ))}
          </ul>
        )}
      </section>

      <SubmitButton fullWidth pendingLabel={usualWeekWords.pending}>
        {words.save}
      </SubmitButton>
    </form>
  );
}
