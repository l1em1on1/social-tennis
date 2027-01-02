"use client";

import type { ReactNode } from "react";
import { TimesChoice } from "@/components/times-choice";
import { SubmitButton } from "@/components/ui/submit-button";
import { saveDefaultTimes } from "@/lib/actions/players";
import type { components } from "@/lib/api/schema";
import { keepEntries } from "@/lib/keep-entries";
import { WEEKDAYS } from "@/lib/times";
import { usualWeekWords } from "@/words/profiles";

type WeekdayTimes = components["schemas"]["WeekdayTimes"];

const CHOICES = [
  { value: "AnyTime", label: usualWeekWords.anyTime },
  { value: "Window", label: usualWeekWords.window },
];

/**
 * A day they pick in a League takes the time for its weekday unless they give
 * it its own. They never say which days the Player plays.
 */
export function DefaultTimesForm({
  playerId,
  leagueId,
  defaults,
}: {
  playerId: string;
  /** To go back to, if the Player came from one. */
  leagueId?: string;
  /** A weekday not listed is any time. */
  defaults: WeekdayTimes[];
}): ReactNode {
  const byDay = new Map(defaults.map((day) => [day.weekday, day]));
  return (
    <form action={saveDefaultTimes} onReset={keepEntries} className="flex flex-col gap-4">
      <input type="hidden" name="playerId" value={playerId} />
      {leagueId && <input type="hidden" name="leagueId" value={leagueId} />}
      <ul className="flex flex-col divide-y divide-border">
        {WEEKDAYS.map((weekday) => {
          const day = byDay.get(weekday);
          const choice = day?.from ? "Window" : "AnyTime";
          return (
            <li key={weekday} className="flex flex-col gap-2 py-3 first:pt-0">
              <span className="font-semibold">{weekday}</span>
              <TimesChoice
                key={`${choice}|${day?.from}|${day?.to}`}
                name={`default-${weekday}`}
                label={weekday}
                options={CHOICES}
                choice={choice}
                from={day?.from}
                to={day?.to}
              />
            </li>
          );
        })}
      </ul>
      <SubmitButton fullWidth pendingLabel={usualWeekWords.pending}>
        {usualWeekWords.submit}
      </SubmitButton>
    </form>
  );
}
