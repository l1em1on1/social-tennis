// Plain logic, no page: @playwright/test rather than Chromatic's test, so no
// snapshot is captured.
import { expect, test } from "@playwright/test";
import { gameCalendarFile } from "../src/lib/calendar";

const game = {
  id: "00000000-0000-4000-8000-000000000001",
  summary: "Tennis: Una v Vic",
  description: "Arranging, Riverside Tennis Club. Division 1, Stage 1.",
  now: new Date("2030-11-30T12:00:00Z"),
};

/** The event's start and end lines, as the file gives them. */
const times = (file: string) => file.split("\r\n").filter((line) => /^DT(START|END)/.test(line));

test("a Game with a start time is an event then, an hour for one set, given in UTC from the Club's time (#276)", () => {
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

test("a Game arranged before start times stays an all-day event", () => {
  const file = gameCalendarFile({ ...game, date: "2030-12-12", startTime: null, timeZone: "Europe/London", setsPerGame: 1 });
  expect(times(file)).toEqual(["DTSTART;VALUE=DATE:20301212", "DTEND;VALUE=DATE:20301213"]);
});
