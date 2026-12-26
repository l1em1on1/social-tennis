/** The one place that formats dates and times: en-GB with a 24-hour clock. */

/**
 * A calendar date as the API writes it ("2026-12-01"), at midnight UTC. Read and formatted in UTC, a date is the
 * calendar date it is: no browser or server zone moves it a day (ADR-0016).
 */
export const asDate = (day: string): Date => new Date(`${day}T00:00:00Z`);

const say = (instant: Date, timeZone: string, options: Intl.DateTimeFormatOptions): string =>
  new Intl.DateTimeFormat("en-GB", { ...options, timeZone }).format(instant);

const sayDate = (day: string, options: Intl.DateTimeFormatOptions): string => say(asDate(day), "UTC", options);

const FULL_DATE = { day: "numeric", month: "short", year: "numeric" } as const;

export const formatDate = (day: string): string => sayDate(day, FULL_DATE);

export const formatDates = (firstDay: string, lastDay: string): string => `${formatDate(firstDay)} – ${formatDate(lastDay)}`;

export const formatDayAndMonth = (day: string): string => sayDate(day, { day: "numeric", month: "long" });

export const formatMonth = (day: string): string => sayDate(day, { month: "long", year: "numeric" });

export const formatDay = (day: string): string => sayDate(day, { weekday: "long", day: "numeric", month: "long" });

export const formatShortDay = (day: string): string => sayDate(day, { weekday: "short", day: "numeric", month: "short" });

/** In two parts, so the weekday has no comma after it. */
const sayDayWithYear = (day: string, length: "long" | "short"): string =>
  `${sayDate(day, { weekday: length })} ${sayDate(day, { day: "numeric", month: length, year: "numeric" })}`;

export const formatDayWithYear = (day: string): string => sayDayWithYear(day, "long");

export const formatShortDayWithYear = (day: string): string => sayDayWithYear(day, "short");

/** The day something happened where the Club is (ADR-0016), said as `formatDate` says a date: "1 Dec 2026". */
export const formatDayOf = (at: string, timeZone: string): string => say(new Date(at), timeZone, FULL_DATE);

export const formatInstant = (at: string, timeZone: string): string =>
  say(new Date(at), timeZone, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false }).replace(" at ", ", ");

/** The time zone of every Club for now (ADR-0016), for an instant that comes with no Club of its own. */
export const CLUBS_TIME_ZONE = "Europe/London";

export const isDay = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
