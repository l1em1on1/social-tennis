---
status: accepted, superseded in part by ADR-0019
---

# Dates are calendar dates in the Club's time zone; instants are UTC; the clock is injected

A Stage has a StartDate and an EndDate, and "play by 30 November" means the end of that day where the club is, not midnight UTC. So League and Stage dates, and the Date a Game was played, are **calendar dates** (`DateOnly`, a Postgres `date`) with no time and no offset. A Club carries an IANA time zone (`Europe/London` for the first club), and a Stage's deadline passes at the end of its EndDate in that zone. Everything that records *when something happened* (a Score edit, a join time, a session expiry) is an instant stored in UTC (`DateTimeOffset`, `timestamptz`).

**The deadline triggers a close attempt; it locks nothing.** When a Stage's deadline passes, an auto-rolling League tries to close it. The Stage stays open while its Resolution Queue is non-empty, and a manually rolled Stage stays open until the Manager closes it. Scores are editable until the Stage *actually* closes (`CONTEXT.md`: Stage, ADR-0008), which can be well after EndDate. So the Score edit lock follows the Stage's closed state, never the date.

No code reads the system clock directly. Handlers and scheduled jobs take `TimeProvider`, so a test can set the time to one second before and after a deadline. Whether a deadline has passed, and so when auto-roll attempts a close, is decided by the clock, and that is among the rules most worth testing (issue #1, Testing Decisions).

## Considered Options

- **Store the deadline as a UTC instant** — rejected: the Manager picks a day, not a moment. An instant derived from that day and the Club's zone is correct, but it is a second copy of the same fact, and it goes stale if the EndDate or the Club's zone is edited. The date and the zone stay the source of truth, and the instant is computed when it is needed.
- **Treat every date as UTC** — rejected: a UK club is on UTC+1 for half the year, so in summer a Stage's deadline would pass at 01:00 local time, an hour late, and the Date played on a Score entered just after local midnight would be recorded as the day before.
- **One app-wide time zone setting** — rejected: the zone belongs to the Club (ADR-0003), and putting it there costs one column.

## Consequences

The web app shows dates as the Club's calendar dates, never converted to the browser's zone. "Is this Stage past its deadline?" is one shared function of (EndDate, Club zone, now) and is not re-derived per handler. The auto-roll scheduler (#10) wakes on a timer and asks that function; it does not schedule a job for a stored instant.

**Amended (2026-11-19): jobs run and exit on a schedule (ADR-0019).** Nothing runs in the background inside the API, and no in-process scheduler wakes on a timer. Time-driven work, such as purging tokens (#112) and later auto-roll (#10), is a job the API image runs and exits (`job <name>`), triggered on a cron schedule by Container Apps. The job takes `TimeProvider` like a handler, so tests set the clock the same way. Accepted: the injected clock was built in #57, and the first scheduled job in #131.

**Amended (2026-11-22): the Club's zone is built (#38).** `Clubs.TimeZone` holds an IANA zone, `Europe/London` for every existing Club and the default for new ones, until a Club can set its own. `ClubCalendar.Today(zone, clock)` is the one place that says what day it is there. Its first use: a Score's Date played must fall from its Stage's first day to today in the Club's zone. There is no bound at the Stage's last day, since the deadline locks nothing.
