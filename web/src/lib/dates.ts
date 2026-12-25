/**
 * Dates and times as the app shows them: the one place that formats them, en-GB with a 24-hour clock. Each shape has
 * its own formatter, named for what it says.
 */

/**
 * A calendar date as the API writes it ("2026-12-01"), at midnight UTC. Read and formatted in UTC, a date is the
 * calendar date it is: no browser or server zone moves it a day (ADR-0016).
 */
export const asDate = (day: string): Date => new Date(`${day}T00:00:00Z`);

/** An instant in words, read on a zone's clock. */
const say = (instant: Date, timeZone: string, options: Intl.DateTimeFormatOptions): string =>
  new Intl.DateTimeFormat("en-GB", { ...options, timeZone }).format(instant);

/** A calendar date in words. It's read in UTC, so no time zone can move it to another day (ADR-0016). */
const sayDate = (day: string, options: Intl.DateTimeFormatOptions): string => say(asDate(day), "UTC", options);

const FULL_DATE = { day: "numeric", month: "short", year: "numeric" } as const;

/** A calendar date with its year, as the screens say most dates: "1 Dec 2026". */
export const formatDate = (day: string): string => sayDate(day, FULL_DATE);

/** Two calendar dates, from and to: "1 Dec 2026 – 4 Jan 2027". */
export const formatDates = (firstDay: string, lastDay: string): string => `${formatDate(firstDay)} – ${formatDate(lastDay)}`;

/** A calendar date with no year: "1 December". */
export const formatDayAndMonth = (day: string): string => sayDate(day, { day: "numeric", month: "long" });

/** The month a calendar date is in: "December 2026". */
export const formatMonth = (day: string): string => sayDate(day, { month: "long", year: "numeric" });

/** A calendar date with its weekday and no year: "Tuesday 1 December". */
export const formatDay = (day: string): string => sayDate(day, { weekday: "long", day: "numeric", month: "long" });

/** A calendar date with its weekday, short, and no year: "Tue 1 Dec". */
export const formatShortDay = (day: string): string => sayDate(day, { weekday: "short", day: "numeric", month: "short" });

/** A date in two parts, so the weekday has no comma after it, as the app writes days ("Friday 20 November 2026"). */
const sayDayWithYear = (day: string, length: "long" | "short"): string =>
  `${sayDate(day, { weekday: length })} ${sayDate(day, { day: "numeric", month: length, year: "numeric" })}`;

/** A calendar date with its weekday and year, as a Social's week is named: "Thursday 26 November 2026". */
export const formatDayWithYear = (day: string): string => sayDayWithYear(day, "long");

/** A calendar date with its weekday and year, short: "Thu 26 Nov 2026". */
export const formatShortDayWithYear = (day: string): string => sayDayWithYear(day, "short");

/** The day something happened where the Club is (ADR-0016), said as `formatDate` says a date: "1 Dec 2026". */
export const formatDayOf = (at: string, timeZone: string): string => say(new Date(at), timeZone, FULL_DATE);

/** When a change was made, where the Club is (ADR-0016): "8 Oct, 20:40". */
export const formatInstant = (at: string, timeZone: string): string =>
  say(new Date(at), timeZone, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false }).replace(" at ", ", ");

/** The time zone of every Club for now (ADR-0016), for an instant that comes with no Club of its own. */
export const CLUBS_TIME_ZONE = "Europe/London";

/** A whole day as the API takes it: YYYY-MM-DD. */
export const isDay = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
