/**
 * A calendar date as the API writes it ("2026-12-01"), at midnight UTC. Read and formatted in UTC, a date is the
 * calendar date it is: no browser or server zone moves it a day (ADR-0016).
 */
export const asDate = (day: string) => new Date(`${day}T00:00:00Z`);

/** A calendar date in words, as the app writes it (en-GB): `sayDate("2026-12-01", { day: "numeric", month: "short" })` is "1 Dec". */
export const sayDate = (day: string, options: Intl.DateTimeFormatOptions) =>
  asDate(day).toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });

/** A whole day as the API takes it: YYYY-MM-DD. */
export const isDay = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
