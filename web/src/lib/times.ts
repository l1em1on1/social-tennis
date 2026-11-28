import type { components } from "@/lib/api/schema";

export type Weekday = components["schemas"]["Weekday"];

/** The days of a usual week (#276), Monday first, as the API orders them. */
export const WEEKDAYS: Weekday[] = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/**
 * Times of day as the API gives them (#276): plain clock times in the Club's
 * time zone ("18:00:00"), with no zone of their own (ADR-0016).
 */

/** "18:00" from "18:00:00" or "18:00": what a time box takes and the pages show. */
export const hhmm = (time: string) => time.slice(0, 5);

/** "18:00–22:00", or "any time" when a window has neither end. */
export const describeWindow = (from?: string | null, to?: string | null) => (from && to ? `${hhmm(from)}–${hhmm(to)}` : "any time");

/** A time a time box sends ("18:00", or "18:00:00" from some browsers). */
export const isTime = (value: unknown): value is string => typeof value === "string" && /^\d{2}:\d{2}(:\d{2})?$/.test(value);
