import { SubmitButton } from "@/components/ui/submit-button";
import { WindowPicker } from "@/components/window-picker";
import { saveAvailability } from "@/lib/actions";
import type { components } from "@/lib/api/schema";
import { WEEKDAYS, describeWindow, type Weekday } from "@/lib/times";

type UsualWeekDay = components["schemas"]["UsualWeekDay"];
type AvailabilityDay = components["schemas"]["AvailabilityDay"];

/** `getUTCDay` counts from Sunday; the week here starts on Monday. */
const weekdayOf = (day: string): Weekday => WEEKDAYS[(asDate(day).getUTCDay() + 6) % 7];

/** A calendar date as the API writes it, read in UTC so no zone moves it a day (ADR-0016). */
const asDate = (day: string) => new Date(`${day}T00:00:00Z`);
const say = (day: string, options: Intl.DateTimeFormatOptions) => asDate(day).toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });

const FREE_CHOICES = [
  { value: "no", label: "Not free" },
  { value: "any", label: "Any time" },
  { value: "window", label: "From … to …" },
];

/** What a usual weekday says, in words: "18:00–22:00", "any time", "not free". */
const usually = (day: UsualWeekDay | undefined) => (day ? describeWindow(day.from, day.to) : "not free");

const choiceOf = (free: boolean, from?: string | null) => (!free ? "no" : from ? "window" : "any");

/**
 * When a Player is free (#9, #276; owner, 2026-11-28): their usual week, then
 * each day of their League's current Stage from today, in one form. Each
 * weekday is not free, any time, or a window; each day follows the usual
 * week ("As usual: 18:00–22:00") or is set differently. Saving sends both:
 * the week, which stands in every League, and the days set differently,
 * replacing the last ones. A list rather than a calendar, so several days
 * change in one save (owner, 2026-11-28).
 */
export function AvailabilityForm({
  leagueId,
  playerId,
  usualWeek,
  days,
}: {
  leagueId: string;
  /** The Acting Player. */
  playerId: string;
  /** Their usual week as saved: the weekdays they're usually free. */
  usualWeek: UsualWeekDay[];
  /** The Stage's days from today to the last it takes, each with what counts on it. */
  days: AvailabilityDay[];
}) {
  const week = new Map(usualWeek.map((day) => [day.weekday, day]));
  const months = Map.groupBy(days, (day) => say(day.date, { month: "long", year: "numeric" }));
  return (
    <form action={saveAvailability} className="flex flex-col gap-6">
      <input type="hidden" name="leagueId" value={leagueId} />
      <input type="hidden" name="playerId" value={playerId} />
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-lg font-semibold">Your usual week</legend>
        <p className="text-sm text-fg-muted">It stands for every day you don&apos;t set below, in every league you play in.</p>
        {WEEKDAYS.map((weekday) => {
          const usual = week.get(weekday);
          return (
            <div key={weekday} className="grid grid-cols-[6.5rem_1fr] items-start gap-2">
              <span className="pt-3 text-sm font-medium">{weekday}</span>
              <WindowPicker
                // The saved setting, so a save that changes it remounts it (see WindowPicker).
                key={usual ? `free|${usual.from}|${usual.to}` : "no"}
                id={`usual-${weekday}`}
                name={`usual-${weekday}`}
                label={`Usually on ${weekday}`}
                options={FREE_CHOICES}
                choice={usual ? choiceOf(true, usual.from) : "no"}
                from={usual?.from}
                to={usual?.to}
              />
            </div>
          );
        })}
      </fieldset>
      {[...months].map(([month, inMonth]) => (
        <fieldset key={month} className="flex flex-col gap-3">
          <legend className="mb-1 text-lg font-semibold">{month}</legend>
          {inMonth.map((day) => (
            <div key={day.date} className="grid grid-cols-[6.5rem_1fr] items-start gap-2">
              <input type="hidden" name="day" value={day.date} />
              <span className="pt-3 text-sm font-medium tabular-nums">{say(day.date, { weekday: "short", day: "numeric", month: "short" })}</span>
              <WindowPicker
                // The saved setting and what the usual week gives, so a save of either remounts it (see WindowPicker).
                key={`${day.own}|${day.free}|${day.from}|${day.to}|${usually(week.get(weekdayOf(day.date)))}`}
                id={`day-${day.date}`}
                name={`day-${day.date}`}
                label={say(day.date, { weekday: "long", day: "numeric", month: "long" })}
                options={[{ value: "usual", label: `As usual: ${usually(week.get(weekdayOf(day.date)))}` }, ...FREE_CHOICES]}
                choice={day.own ? choiceOf(day.free, day.from) : "usual"}
                from={day.own ? day.from : null}
                to={day.own ? day.to : null}
              />
            </div>
          ))}
        </fieldset>
      ))}
      <SubmitButton fullWidth pendingLabel="Saving…">
        Save when you&apos;re free
      </SubmitButton>
    </form>
  );
}
