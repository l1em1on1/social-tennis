import { availabilityWords } from "@/words/availability";
import type { components } from "@/lib/api/schema";

export type Weekday = components["schemas"]["Weekday"];

/** Monday first, as default times are ordered. */
export const WEEKDAYS: Weekday[] = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/**
 * Plain clock times in the Club's time zone, with no zone of their own
 * (ADR-0016).
 */

export const hhmm = (time: string): string => time.slice(0, 5);

/** "18:00–22:00", or "any time" when a window has neither end. */
export const describeWindow = (from?: string | null, to?: string | null): string =>
  from && to ? `${hhmm(from)}–${hhmm(to)}` : availabilityWords.any;

export const isTime = (value: unknown): value is string => typeof value === "string" && /^\d{2}:\d{2}(:\d{2})?$/.test(value);

export type WindowProblem = "no-start" | "no-end" | "order";

/** The API says so too (`TimeRules.WindowProblem`). */
export function windowProblem(from: unknown, to: unknown): WindowProblem | null {
  if (!isTime(from)) return "no-start";
  if (!isTime(to)) return "no-end";
  return hhmm(from) < hhmm(to) ? null : "order";
}

/** "invalid" unless both times are there, in order. */
export function windowOf(formData: FormData, name: string): { from: string; to: string } | "invalid" {
  const from = formData.get(`${name}-from`);
  const to = formData.get(`${name}-to`);
  return isTime(from) && isTime(to) && !windowProblem(from, to) ? { from: hhmm(from), to: hhmm(to) } : "invalid";
}

/**
 * "Mon–Fri 18:00–22:00 · Sat–Sun any time". A weekday with none is any time.
 */
export function summariseDefaults(days: { weekday: Weekday; from: string | null; to: string | null }[]): string {
  const byDay = new Map(days.map((day) => [day.weekday, describeWindow(day.from, day.to)]));
  const runs: { time: string; first: number; last: number }[] = [];
  WEEKDAYS.forEach((weekday, index) => {
    const time = byDay.get(weekday) ?? availabilityWords.any;
    const run = runs.at(-1);
    if (run && run.time === time) run.last = index;
    else runs.push({ time, first: index, last: index });
  });
  if (runs.length === 1) return availabilityWords.everyDay(runs[0].time);
  const short = (index: number): string => WEEKDAYS[index].slice(0, 3);
  return runs.map((run) => `${short(run.first)}${run.last > run.first ? `–${short(run.last)}` : ""} ${run.time}`).join(" · ");
}
