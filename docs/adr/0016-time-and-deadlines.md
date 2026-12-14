---
status: accepted
---

# Time and deadlines

"Play by 30 November" means the end of that day where the club is, not midnight UTC. A UK club is an hour ahead of UTC for half the year.

## Decision

- **A date a person picks is a calendar date,** with no time and no offset: a League's and a Stage's dates, a Game's Date played, a Social week's date.
- **A Club carries an IANA time zone,** and its dates are read in it. A Stage's deadline passes at the end of its last day there. `Domain/ClubCalendar.cs` is the one place that says what day it is at a Club, and turns a date and time there into an instant.
- **When something happened is an instant, stored in UTC:** a Score's edit, a join time, a session's expiry.
- **A deadline locks nothing.** Passing it makes an auto-rolling League try to close its Stage. A Stage stays open until it actually closes, and Scores stay editable until then (`CONTEXT.md`: Stage).
- **The clock is injected.** Nothing in the API reads the system clock: handlers and jobs take `TimeProvider`, so a test can stand either side of a deadline.
- **Time-driven work is a job that runs and exits,** on a schedule (ADR-0019). Nothing in the API wakes on a timer.
- **The web shows a Club's dates as they are,** never converted to the browser's zone, and shows an instant in the Club's zone.

## Turned down

- **Storing a deadline as an instant.** The manager picks a day. An instant worked out from it is a second copy that goes stale when the date or the zone changes.
- **Treating every date as UTC.** In summer a deadline would pass at 01:00, and a Score entered just after midnight would be dated the day before.
- **One time zone for the whole app.** The zone is the Club's.

## Consequences

- Every Club is on `Europe/London` until a Club can set its own.
- A rule about "today" asks `ClubCalendar`, never the clock's date.
