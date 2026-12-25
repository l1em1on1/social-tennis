import { asDate } from "@/lib/dates";

const MINUTE_MS = 60 * 1000;

/**
 * A calendar file (RFC 5545) for one arranged Game: an event at its start
 * time, an hour long for one set and two for best of three, or an all-day
 * event on its agreed Date for a Game arranged before start times. A start
 * time is the Club's clock (ADR-0016), so the file gives it in UTC, which
 * every calendar shows in its own zone, with no time zone to describe. Named
 * for its Sides, with the Court as its location. Lines end in CRLF and are
 * folded at 75 octets; text values escape backslashes, semicolons, commas and
 * newlines. The API writes the same file for the email sent when a Date is
 * agreed (`Notifications/GameCalendarFile.cs`): the two say the same, line for
 * line, so change both.
 */
export function gameCalendarFile(game: {
  id: string;
  /** The agreed Date, YYYY-MM-DD. */
  date: string;
  /** The agreed start time, HH:MM[:SS] on the Club's clock; none for a Game arranged before start times. */
  startTime?: string | null;
  /** The Club's time zone, for the start time. */
  timeZone: string;
  /** Sets in a Game, for how long it lasts: 1 or 3. */
  setsPerGame: number;
  summary: string;
  description: string;
  court?: string | null;
  /** When the file is made, for DTSTAMP. */
  now: Date;
}): string {
  const stamp = utc(game.now);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Hits & Giggles//Tennis leagues//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${game.id}@hitsandgiggles`,
    `DTSTAMP:${stamp}`,
    ...when(game),
    `SUMMARY:${text(game.summary)}`,
    ...(game.court ? [`LOCATION:${text(game.court)}`] : []),
    `DESCRIPTION:${text(game.description)}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}

/** DTSTART and DTEND: at the start time for its length, or the whole day. */
function when(game: { date: string; startTime?: string | null; timeZone: string; setsPerGame: number }): string[] {
  if (!game.startTime) {
    const day = game.date.replaceAll("-", "");
    const next = new Date(asDate(game.date).getTime() + 24 * 60 * MINUTE_MS).toISOString().slice(0, 10).replaceAll("-", "");
    return [`DTSTART;VALUE=DATE:${day}`, `DTEND;VALUE=DATE:${next}`];
  }
  const start = instantOf(game.date, game.startTime, game.timeZone);
  const minutes = game.setsPerGame >= 3 ? 120 : 60;
  return [`DTSTART:${utc(start)}`, `DTEND:${utc(new Date(start.getTime() + minutes * MINUTE_MS))}`];
}

/** An instant as a UTC date-time: 20301212T190000Z. */
const utc = (instant: Date): string =>
  instant
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");

/**
 * The instant a time on a date is reached where the Club is: the wall-clock time read as UTC, less the zone's offset
 * then. The offset is taken at a first guess and again at the result, so a time near a change of clocks takes the
 * offset in force at it. A time the clocks skip as they go forward (01:30 in London, 02:30 in New York) has no instant:
 * it comes out at the later of the two readings, an hour on, as a clock that was set forward shows it, on either side
 * of UTC.
 */
function instantOf(date: string, time: string, timeZone: string): Date {
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  const wall = Date.UTC(year, month - 1, day, hour, minute);
  const guess = wall - offsetAt(wall, timeZone);
  const instant = wall - offsetAt(guess, timeZone);
  return new Date(instant + offsetAt(instant, timeZone) === wall ? instant : Math.max(guess, instant));
}

/** How far a zone's clocks are ahead of UTC at an instant, in milliseconds. */
function offsetAt(instant: number, timeZone: string): number {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(new Date(instant))
      .map((part) => [part.type, Number(part.value)]),
  );
  const shown = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
  return shown - (instant - (instant % 1000));
}

/** A value as an iCalendar text: its backslashes, semicolons, commas and line breaks escaped (RFC 5545, 3.3.11). */
const text = (value: string): string =>
  value.replaceAll("\\", "\\\\").replaceAll(";", "\\;").replaceAll(",", "\\,").replace(/\r?\n/g, "\\n");

/** Folds a line longer than 75 octets: a CRLF and a space before each further part, never inside a character. */
function fold(line: string): string {
  const encoder = new TextEncoder();
  const parts: string[] = [];
  let current = "";
  for (const character of line) {
    const limit = parts.length === 0 ? 75 : 74;
    if (encoder.encode(current + character).length > limit) {
      parts.push(current);
      current = "";
    }
    current += character;
  }
  parts.push(current);
  return parts.join("\r\n ");
}
