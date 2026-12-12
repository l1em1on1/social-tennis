/**
 * A calendar date as the API writes it ("2026-12-01"), at midnight UTC. Read and formatted in UTC, a date is the
 * calendar date it is: no browser or server zone moves it a day (ADR-0016).
 */
export const asDate = (day: string) => new Date(`${day}T00:00:00Z`);

/** A calendar date in words, as the app writes it (en-GB): `sayDate("2026-12-01", { day: "numeric", month: "short" })` is "1 Dec". */
export const sayDate = (day: string, options: Intl.DateTimeFormatOptions) =>
  asDate(day).toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });
