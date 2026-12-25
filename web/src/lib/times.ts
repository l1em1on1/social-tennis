import type { components } from "@/lib/api/schema";

export type Weekday = components["schemas"]["Weekday"];

/** Monday first, as default times are ordered. */
export const WEEKDAYS: Weekday[] = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/**
 * Times of day as the API gives them: plain clock times in the Club's
 * time zone ("18:00:00"), with no zone of their own (ADR-0016).
 */

/** "18:00" from "18:00:00" or "18:00": what a time box takes and the pages show. */
export const hhmm = (time: string): string => time.slice(0, 5);

/** "18:00–22:00", or "any time" when a window has neither end. */
export const describeWindow = (from?: string | null, to?: string | null): string => (from && to ? `${hhmm(from)}–${hhmm(to)}` : "any time");

/** A time a time box sends ("18:00", or "18:00:00" from some browsers). */
export const isTime = (value: unknown): value is string => typeof value === "string" && /^\d{2}:\d{2}(:\d{2})?$/.test(value);

/** A "From – to" in the form: both times, in order, as the API takes them; "invalid" otherwise. */
export function windowOf(formData: FormData, name: string): { from: string; to: string } | "invalid" {
  const from = formData.get(`${name}-from`);
  const to = formData.get(`${name}-to`);
  // Both ends, the second after the first: the API says so too, but a refusal here keeps the rest of the form's work.
  return isTime(from) && isTime(to) && hhmm(from) < hhmm(to) ? { from: hhmm(from), to: hhmm(to) } : "invalid";
}

/**
 * A Player's default times in a line: runs of weekdays with the same time, "Mon–Fri 18:00–22:00 · Sat–Sun any
 * time". A weekday with none is any time.
 */
export function summariseDefaults(days: { weekday: Weekday; from: string | null; to: string | null }[]): string {
  const byDay = new Map(days.map((day) => [day.weekday, describeWindow(day.from, day.to)]));
  const runs: { time: string; first: number; last: number }[] = [];
  WEEKDAYS.forEach((weekday, index) => {
    const time = byDay.get(weekday) ?? "any time";
    const run = runs.at(-1);
    if (run && run.time === time) run.last = index;
    else runs.push({ time, first: index, last: index });
  });
  if (runs.length === 1) return `Every day ${runs[0].time}`;
  /** A weekday in three letters, by its place in the week from Monday. */
  const short = (index: number): string => WEEKDAYS[index].slice(0, 3);
  return runs.map((run) => `${short(run.first)}${run.last > run.first ? `–${short(run.last)}` : ""} ${run.time}`).join(" · ");
}
