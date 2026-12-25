// Plain logic, no page: @playwright/test rather than Chromatic's test, which opens one.
import { expect, test } from "@playwright/test";
import { gameCalendarFile } from "../src/lib/calendar";

const game = {
  id: "00000000-0000-4000-8000-000000000001",
  summary: "Tennis: Una v Vic",
  description: "Arranging, Riverside Tennis Club. Division 1, Stage 1.",
  now: new Date("2030-11-30T12:00:00Z"),
};

/** The event's start and end lines, as the file gives them. */
const times = (file: string): string[] => file.split("\r\n").filter((line) => /^DT(START|END)/.test(line));

test("a Game with a start time is an event then, an hour for one set, given in UTC from the Club's time", () => {
  // London is on GMT in December.
  const file = gameCalendarFile({ ...game, date: "2030-12-12", startTime: "19:00:00", timeZone: "Europe/London", setsPerGame: 1 });
  expect(times(file)).toEqual(["DTSTART:20301212T190000Z", "DTEND:20301212T200000Z"]);
});

test("on summer time the hour moves, and best of three takes two hours", () => {
  const file = gameCalendarFile({ ...game, date: "2030-07-15", startTime: "18:30:00", timeZone: "Europe/London", setsPerGame: 3 });
  expect(times(file)).toEqual(["DTSTART:20300715T173000Z", "DTEND:20300715T193000Z"]);
});

test("a Club in another time zone gives its own clock's time, past midnight in UTC", () => {
  // New York is five hours behind UTC in December.
  const file = gameCalendarFile({ ...game, date: "2030-12-12", startTime: "19:30:00", timeZone: "America/New_York", setsPerGame: 1 });
  expect(times(file)).toEqual(["DTSTART:20301213T003000Z", "DTEND:20301213T013000Z"]);
});

test("on the day the clocks change, a time before it, one after and one they skip each come out as a clock shows them", () => {
  /** When a Game at this time in this time zone starts, as its calendar file says it. */
  const at = (date: string, startTime: string, timeZone: string): string =>
    times(gameCalendarFile({ ...game, date, startTime, timeZone, setsPerGame: 1 }))[0];
  // London goes forward at 01:00 GMT on 30 March 2031: 00:30 is still GMT, 03:30 is summer time.
  expect(at("2031-03-30", "00:30", "Europe/London")).toBe("DTSTART:20310330T003000Z");
  expect(at("2031-03-30", "03:30", "Europe/London")).toBe("DTSTART:20310330T023000Z");
  // 01:30 never happens there: it comes out an hour later, at 02:30 summer time.
  expect(at("2031-03-30", "01:30", "Europe/London")).toBe("DTSTART:20310330T013000Z");
  // New York, behind UTC, goes forward at 02:00 on 9 March 2031: 02:30 is skipped, and comes out at 03:30 too.
  expect(at("2031-03-09", "02:30", "America/New_York")).toBe("DTSTART:20310309T073000Z");
  expect(at("2031-03-09", "03:30", "America/New_York")).toBe("DTSTART:20310309T073000Z");
});

test("a Game arranged before start times stays an all-day event", () => {
  const file = gameCalendarFile({ ...game, date: "2030-12-12", startTime: null, timeZone: "Europe/London", setsPerGame: 1 });
  expect(times(file)).toEqual(["DTSTART;VALUE=DATE:20301212", "DTEND;VALUE=DATE:20301213"]);
});
