import { expect, test } from "@playwright/test";
import {
  formatDate,
  formatDates,
  formatDay,
  formatDayAndMonth,
  formatDayOf,
  formatDayWithYear,
  formatInstant,
  formatMonth,
  formatShortDay,
  formatShortDayWithYear,
} from "../../src/lib/dates";

test("a calendar date is said in each of its shapes, and stays the date it is in any zone", () => {
  const before = process.env.TZ;
  try {
    // West of Greenwich, midnight UTC is still the day before; east of it, a zone a day ahead for half of it.
    for (const zone of ["UTC", "America/Los_Angeles", "Pacific/Kiritimati"]) {
      process.env.TZ = zone;
      expect(formatDate("2026-12-01"), zone).toBe("1 Dec 2026");
      expect(formatDates("2026-12-01", "2027-01-04"), zone).toBe("1 Dec 2026 – 4 Jan 2027");
      expect(formatDayAndMonth("2026-12-01"), zone).toBe("1 December");
      expect(formatMonth("2026-12-01"), zone).toBe("December 2026");
      expect(formatDay("2026-12-01"), zone).toBe("Tuesday 1 December");
      expect(formatShortDay("2026-12-01"), zone).toBe("Tue 1 Dec");
      // No comma after the weekday.
      expect(formatDayWithYear("2026-11-26"), zone).toBe("Thursday 26 November 2026");
      expect(formatDayWithYear("2027-01-01"), zone).toBe("Friday 1 January 2027");
      expect(formatShortDayWithYear("2026-11-26"), zone).toBe("Thu 26 Nov 2026");
    }
  } finally {
    if (before === undefined) delete process.env.TZ;
    else process.env.TZ = before;
  }
});

test("the day something happened is the day it was where the Club is", () => {
  expect(formatDayOf("2026-06-30T22:30:00Z", "Europe/London")).toBe("30 Jun 2026");
  // Late in the evening in UTC is already tomorrow in summer.
  expect(formatDayOf("2026-06-30T23:30:00Z", "Europe/London")).toBe("1 Jul 2026");
  expect(formatDayOf("2026-10-08T02:40:00Z", "America/New_York")).toBe("7 Oct 2026");
});

test("an instant is said where the Club is, whatever zone the server keeps", () => {
  const cases: [string, string, string][] = [
    // British Summer Time: an hour ahead of UTC.
    ["2026-10-08T19:40:00Z", "Europe/London", "8 Oct, 20:40"],
    // Greenwich Mean Time, after the clocks go back.
    ["2026-11-08T19:40:00Z", "Europe/London", "8 Nov, 19:40"],
    // Late in the evening in UTC is already tomorrow in summer…
    ["2026-06-30T23:30:00Z", "Europe/London", "1 Jul, 00:30"],
    // …and midnight is 00, not 24.
    ["2026-12-31T00:00:00Z", "Europe/London", "31 Dec, 00:00"],
    // The hour the clocks go back (25 Oct 2026, 01:00 UTC) happens twice.
    ["2026-10-25T00:30:00Z", "Europe/London", "25 Oct, 01:30"],
    ["2026-10-25T01:30:00Z", "Europe/London", "25 Oct, 01:30"],
    // A Club elsewhere reads the same instant on its own clock, and its own day.
    ["2026-10-08T19:40:00Z", "Australia/Sydney", "9 Oct, 06:40"],
    ["2026-10-08T02:40:00Z", "America/New_York", "7 Oct, 22:40"],
    // An offset in the instant doesn't change what it is.
    ["2026-10-08T21:40:00+02:00", "Europe/London", "8 Oct, 20:40"],
  ];
  for (const [at, timeZone, said] of cases) {
    expect(formatInstant(at, timeZone), `${at} in ${timeZone}`).toBe(said);
  }
});
