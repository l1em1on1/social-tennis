import { expect, test } from "@playwright/test";
import { describeCourtsFilled } from "../../src/words/social-courts";
import { drawTapWords, emptyPlaces, socialDrawWords } from "../../src/words/social-draw";
import { describeMove, listPlannerWords, whatTakingOffDoes } from "../../src/words/social-list-planner";
import { socialRunningWords, weekNow, weekPillWords } from "../../src/words/social-running";
import { gameCount, nextSocialWords } from "../../src/words/socials";
import { socialWeekStats } from "../../src/lib/social-week-stats";
import {
  closureOn,
  comingUp,
  describeClash,
  describeClosure,
  describeCourts,
  describeFormat,
  describeKeptOut,
  describePlace,
  describeWhoFor,
  inTheRiver,
  isWeekDate,
  keptOutLabel,
  pastWeeksPager,
  placeOf,
  placesOf,
  resultFor,
  roundsIn,
  waitingForDraw,
  weeksOffset,
  whoMovesIfRedrawn,
  whyOutOfDate,
  type SocialCourt,
  type SocialDraw,
  type SocialSingles,
  type SocialWeekStatus,
} from "../../src/lib/social";

test("places come from the courts and the top of the list, as the API cuts them", () => {
  // SocialPlacesTests' table (api/tests): the Ins, top first, "s" ticked "Happy to play singles", "d" didn't.
  const cases: [SocialSingles, number, string, number, number, number][] = [
    // Doubles only: four a court; one, two or three over wait, and so does everyone past the courts.
    ["None", 3, "", 0, 0, 0],
    ["None", 3, "ddd", 0, 0, 0],
    ["None", 3, "dddd", 4, 1, 0],
    ["None", 3, "ddddss", 4, 1, 0],
    ["None", 3, "ddddddddddd", 8, 2, 0],
    ["None", 3, "dddddddddddd", 12, 3, 0],
    ["None", 3, "ddddddddddddss", 12, 3, 0],
    // Singles allowed: exactly two over, with a court free, and at least two ticks anywhere on the list.
    ["Allowed", 3, "ss", 2, 0, 1],
    ["Allowed", 3, "sd", 0, 0, 0],
    ["Allowed", 3, "ddddss", 6, 1, 1],
    ["Allowed", 3, "ssssds", 6, 1, 1],
    ["Allowed", 3, "ssdddd", 6, 1, 1],
    ["Allowed", 3, "dsddsd", 6, 1, 1],
    ["Allowed", 3, "sddddd", 4, 1, 0],
    ["Allowed", 3, "ddddsd", 4, 1, 0],
    ["Allowed", 3, "dddddd", 4, 1, 0],
    ["Allowed", 3, "ddddsss", 4, 1, 0],
    ["Allowed", 3, "ddddddddss", 10, 2, 1],
    ["Allowed", 3, "sdsddddddd", 10, 2, 1],
    // No court free: every court has four.
    ["Allowed", 3, "ssssssssssssss", 12, 3, 0],
    ["Allowed", 1, "ssssss", 4, 1, 0],
    // Singles only: two a court; one over waits.
    ["Only", 3, "d", 0, 0, 0],
    ["Only", 3, "ddddd", 4, 0, 2],
    ["Only", 3, "dddddd", 6, 0, 3],
    ["Only", 3, "ddddddd", 6, 0, 3],
  ];
  for (const [singles, courts, list, playing, doublesCourts, singlesCourts] of cases) {
    const ticks = [...list].map((mark) => mark === "s");
    expect(placesOf(singles, courts, ticks), `${singles}, ${courts} courts: "${list}"`).toEqual({ playing, doublesCourts, singlesCourts });
  }
});

test("the courts the places fill are said in words", () => {
  const filled = (doublesCourts: number, singlesCourts: number): string => describeCourtsFilled({ doublesCourts, singlesCourts });

  expect(filled(0, 0)).toBe("no courts yet");
  expect(filled(1, 0)).toBe("1 doubles court");
  expect(filled(2, 1)).toBe("2 doubles courts and a singles court");
  expect(filled(0, 1)).toBe("a singles court");
  expect(filled(0, 3)).toBe("3 singles courts");
});

test("a week's rounds are its length over the round's, rounded down", () => {
  const cases: [string, string, number, number][] = [
    ["19:00:00", "21:00:00", 20, 6],
    ["19:00", "21:00", 25, 4],
    ["19:00", "21:00", 120, 1],
    ["19:00", "21:00", 121, 0],
    ["09:30:00", "10:15", 15, 3],
    // Not known yet, on a form half filled in: no rounds, rather than NaN or Infinity.
    ["", "21:00", 20, 0],
    ["19:00", "", 20, 0],
    ["19:00", "21:00", 0, 0],
    ["19:00", "21:00", Number.NaN, 0],
    ["21:00", "19:00", 20, 0],
    ["19:00", "19:00", 20, 0],
  ];
  for (const [start, end, minutes, rounds] of cases) {
    expect(roundsIn(start, end, minutes), `${start}–${end} in ${minutes}s`).toBe(rounds);
  }
});

const court = (number: number, id = `court-${number}`): SocialCourt => ({ id, number, surface: "Astro", lights: false, closure: null });

test("courts are named by their numbers at the Club, the top court first", () => {
  expect(describeCourts([])).toBe("No courts");
  expect(describeCourts([court(6)])).toBe("Court 6");
  expect(describeCourts([court(6), court(2)])).toBe("Courts 6 and 2");
  expect(describeCourts([court(6), court(2), court(5)])).toBe("Courts 6, 2 and 5");
});

test("a closure's days are said as short as they can be", () => {
  expect(describeClosure({ firstDay: "2027-03-03", lastDay: "2027-03-10" })).toBe("3–10 March");
  expect(describeClosure({ firstDay: "2027-03-03", lastDay: "2027-03-03" })).toBe("3 March");
  expect(describeClosure({ firstDay: "2027-03-03", lastDay: null })).toBe("from 3 March");
  expect(describeClosure({ firstDay: "2027-03-28", lastDay: "2027-04-02" })).toBe("28 March–2 April");
  // The same month of another year is another month.
  expect(describeClosure({ firstDay: "2026-12-28", lastDay: "2027-12-02" })).toBe("28 December–2 December");
});

test.describe("the closure a court is in on a day, as the API's CourtClosure.On", () => {
  const day = "2027-03-15";
  const longer = { firstDay: "2027-03-01", lastDay: "2027-03-20" };
  const later = { firstDay: "2027-03-10", lastDay: "2027-03-20" };
  const shorter = { firstDay: "2027-03-03", lastDay: "2027-03-16" };
  const over = { firstDay: "2027-03-03", lastDay: "2027-03-14" };
  const open = { firstDay: "2027-03-12", lastDay: null };

  test("is the one that ends last, and of those the one that began first", () => {
    expect(closureOn([shorter, later, longer, over], day)).toBe(longer);
    expect(closureOn([longer, later], day)).toBe(longer);
    expect(closureOn([later, longer], day)).toBe(longer);
    expect(closureOn([longer, open], day)).toBe(open);
    expect(closureOn([over], day)).toBeNull();
    expect(closureOn([], day)).toBeNull();
  });

  test("covers its first and last days and those between", () => {
    const closure = { firstDay: "2027-03-03", lastDay: "2027-03-10" };
    const closed = (date: string): boolean => closureOn([closure], date) !== null;

    expect(["2027-03-02", "2027-03-03", "2027-03-10", "2027-03-11"].map(closed)).toEqual([false, true, true, false]);
    expect(["2027-03-11", "2027-03-12", "2032-03-12"].map((date) => closureOn([open], date) !== null)).toEqual([false, true, true]);
  });

  test("leaves the list it was given in its order", () => {
    const closures = [shorter, later, longer];
    closureOn(closures, day);

    expect(closures).toEqual([shorter, later, longer]);
  });
});

test("a clash names the other Socials with the court then, or says nothing", () => {
  const clashes = [
    { courtId: "court-3", socialName: "Mixed Doubles" },
    { courtId: "court-4", socialName: "Juniors" },
    { courtId: "court-3", socialName: "Rusty Rackets" },
  ];

  expect(describeClash(court(3), clashes)).toBe("Heads-up: Mixed Doubles and Rusty Rackets have Court 3 then too.");
  expect(describeClash(court(4), clashes)).toBe("Heads-up: Juniors has Court 4 then too.");
  expect(describeClash(court(5), clashes)).toBeNull();
});

test("a Social's format and who it's for are said in a few words", () => {
  expect(describeFormat("FullRedraw", null)).toBe("Full redraw");
  expect(describeFormat("UpAndDownTheRiver", "ByLevel")).toBe("Up and down the river, by level");
  expect(describeFormat("UpAndDownTheRiver", "AtRandom")).toBe("Up and down the river, at random");
  expect(describeFormat("UpAndDownTheRiver", null)).toBe("Up and down the river");
  // A start left over from the river isn't said for another format.
  expect(describeFormat("NeighbouringCourts", "ByLevel")).toBe("Neighbouring courts");

  const whoFor = (minLevel: number | null, maxLevel: number | null, gender: "Female" | "Male" | null): string =>
    describeWhoFor({ minLevel, maxLevel, gender, invitationOnly: false }, "member");
  expect(whoFor(null, null, null)).toBe("Anyone");
  expect(whoFor(3, 5, "Female")).toBe("Levels 3–5 · Women");
  expect(whoFor(2, 2, "Male")).toBe("Level 2 · Men");
  expect(whoFor(1, 4, null)).toBe("Levels 1–4");
  expect(whoFor(null, null, "Male")).toBe("Men");
  // An invitation overrides the limits, so they aren't said.
  const invited = { minLevel: 3, maxLevel: 5, gender: "Female", invitationOnly: true } as const;
  expect(describeWhoFor(invited, "manager")).toBe("Invited members");
  expect(describeWhoFor(invited, "member")).toBe("Private");
});

test("a Player kept out of a Social reads who it's for, and who gives a level", () => {
  const social = { minLevel: 2, maxLevel: 4, gender: "Female" as const };

  expect(describeKeptOut({ limit: "Levels", social })).toBe("This one's for women at levels 2 to 4.");
  expect(describeKeptOut({ limit: "NotInvited", social })).toBe(
    "A private social, for invited members only. Its managers send the invitations.",
  );
  expect(describeKeptOut({ limit: "Gender", social: { ...social, minLevel: null, maxLevel: null } })).toBe("This one's for women.");
  expect(describeKeptOut({ limit: "Levels", social: { minLevel: 3, maxLevel: 3, gender: null } })).toBe("This one's for level 3.");
  expect(describeKeptOut({ limit: "NoLevel", social: { minLevel: 2, maxLevel: 4, gender: null } })).toBe(
    "This one's for levels 2 to 4, and you haven't got a level yet. A club manager sets levels.",
  );
  expect(keptOutLabel({ limit: "Gender", gender: "Male" })).toBe("For men");
  expect(keptOutLabel({ limit: "Gender", gender: "Female" })).toBe("For women");
  expect(keptOutLabel({ limit: "NoLevel", gender: null })).toBe("Needs a level");
  expect(keptOutLabel({ limit: "Levels", gender: "Female" })).toBe("Not your level");
  expect(keptOutLabel({ limit: "NotInvited", gender: null })).toBe("Private");
});

test("a week is named in a path by its date, and a page of past weeks by a whole offset", () => {
  expect(["2026-11-26", "2026-1-26", "26-11-2026", "2026-11-26T00:00", "", undefined, 20261126].map(isWeekDate)).toEqual([
    true,
    false,
    false,
    false,
    false,
    false,
    false,
  ]);
  expect(["10", "0", "9999", "10000", "-10", "1.5", "ten", "", undefined, ["10"]].map(weeksOffset)).toEqual([
    10, 0, 9999, 0, 0, 0, 0, 0, 0, 0,
  ]);
});

test("past weeks page ten at a time, the first page with no offset in its link", () => {
  const cases: [number, number, string | undefined, string | undefined][] = [
    [0, 10, undefined, undefined],
    [0, 11, undefined, "/socials/s?past=10"],
    [10, 11, "/socials/s", undefined],
    [10, 25, "/socials/s", "/socials/s?past=20"],
    [20, 25, "/socials/s?past=10", undefined],
    // An offset typed into the URL, off the pages' steps, still gets back to the first page.
    [5, 25, "/socials/s", "/socials/s?past=15"],
    [0, 0, undefined, undefined],
  ];
  for (const [offset, total, previousHref, nextHref] of cases) {
    expect(pastWeeksPager("/socials/s", offset, total), `${offset} of ${total}`).toEqual({ previousHref, nextHref });
  }
});

test("the weeks to come a member sees: the next two played, the weeks off around them, and any opened early", () => {
  // O open, U not open yet, C cancelled, S under way: weeks in date order; what's shown, by position.
  const STATUS: Record<string, SocialWeekStatus> = { O: "Open", U: "Upcoming", C: "Cancelled", S: "Started" };
  const cases: [string, number[]][] = [
    ["OUUUU", [0, 1]],
    ["SOUUU", [0, 1]],
    ["COUUU", [0, 1, 2]],
    ["OCUUU", [0, 1, 2]],
    ["OCCUU", [0, 1, 2, 3]],
    // Opened early by its managers: shown, though past the second week played.
    ["OUUOU", [0, 1, 3]],
    // No second week played in range: all of them, to say the rest are off.
    ["OCCCC", [0, 1, 2, 3, 4]],
    ["CCCCC", [0, 1, 2, 3, 4]],
    ["O", [0]],
    ["", []],
  ];
  for (const [weeks, shown] of cases) {
    const list = [...weeks].map((mark, index) => ({ index, status: STATUS[mark] }));
    expect(
      comingUp(list).map((week) => week.index),
      weeks || "no weeks",
    ).toEqual(shown);
  }
});

type ListEntry = SocialDraw["nowIn"][number];
type SessionList = Parameters<typeof placeOf>[0]["list"];

const listEntry = (name: string): ListEntry => ({
  id: `entry-${name}`,
  playerId: `player-${name}`,
  name,
  guest: false,
  happyToPlaySingles: false,
  socialRating: null,
  details: null,
});
const list = (playing: string[], waiting: string[], doublesCourts: number, singlesCourts = 0): SessionList => ({
  playing: playing.map(listEntry),
  waiting: waiting.map(listEntry),
  maybes: [],
  doublesCourts,
  singlesCourts,
});
/** A draw whose places are held by `holders`, in order; null is an empty place. */
const draw = (holders: (string | null)[], changes: Partial<SocialDraw> = {}): SocialDraw => ({
  format: "FullRedraw",
  riverStart: null,
  roundCount: 6,
  doublesCourts: Math.floor(holders.length / 4),
  singlesCourts: 0,
  madeAt: "2026-11-26T18:00:00Z",
  places: holders.map((holder, index) => ({
    place: index + 1,
    entryId: holder && `entry-${holder}`,
    playerId: holder && `player-${holder}`,
    name: holder,
    guest: false,
    empty: holder === null,
  })),
  rounds: [],
  outOfDate: false,
  nowIn: [],
  nowOut: [],
  canAddGames: false,
  placesVersion: 1,
  ...changes,
});
const courts = (count: number): SocialCourt[] => Array.from({ length: count }, (_, index) => court(index + 1));
const names = (entries: { name: string }[]): string[] => entries.map((entry) => entry.name);

test.describe("a Player's place on a week", () => {
  const player = (name: string, answer: "In" | "Maybe" | "Out" | null, rounds = 0): Parameters<typeof placeOf>[1] => ({
    playerId: `player-${name}`,
    answer,
    rounds: Array.from({ length: rounds }, () => ({}) as Parameters<typeof placeOf>[1]["rounds"][number]),
  });
  const five = list(["Ann", "Bob", "Cat", "Dan"], ["Eve", "Fay"], 1);

  test("is their reply, unless they're In", () => {
    const week = { list: five, courts: courts(1), draw: null };

    expect(placeOf(week, player("Ann", "Maybe"))).toEqual({ kind: "maybe" });
    expect(placeOf(week, player("Ann", "Out"))).toEqual({ kind: "out" });
    expect(placeOf(week, player("Ann", null))).toEqual({ kind: "none" });
  });

  test("before a draw, is the list's cut by the courts: waiting in line only once every court is full", () => {
    const full = { list: five, courts: courts(1), draw: null };
    const courtFree = { list: five, courts: courts(2), draw: null };

    expect(placeOf(full, player("Ann", "In"))).toEqual({ kind: "playing" });
    expect(placeOf(full, player("Eve", "In"))).toEqual({ kind: "waiting", line: 1, played: false });
    expect(placeOf(full, player("Fay", "In"))).toEqual({ kind: "waiting", line: 2, played: false });
    // A court still free, and too few in to fill it: nobody's ahead of them in a line.
    expect(placeOf(courtFree, player("Eve", "In"))).toEqual({ kind: "filling" });
    // A singles court counts toward the courts filled.
    const withSingles = { list: list(["Ann", "Bob", "Cat", "Dan", "Eve", "Fay"], ["Gus"], 1, 1), courts: courts(2), draw: null };
    expect(placeOf(withSingles, player("Gus", "In"))).toEqual({ kind: "waiting", line: 1, played: false });
  });

  test("once there's a draw, the draw says it: rounds are a place, and the line counts those holding none", () => {
    // Bob left with nobody waiting then, so the draw kept Eve, whom the list's cut now leaves waiting; Fay and Gus joined since.
    const week = {
      list: list(["Ann", "Cat", "Dan", "Fay"], ["Eve", "Gus"], 1),
      courts: courts(1),
      draw: draw(["Ann", "Eve", "Cat", "Dan"]),
    };

    expect(placeOf(week, player("Eve", "In", 6))).toEqual({ kind: "playing" });
    expect(placeOf(week, player("Fay", "In"))).toEqual({ kind: "waiting", line: 1, played: false });
    expect(placeOf(week, player("Gus", "In"))).toEqual({ kind: "waiting", line: 2, played: false });
    expect(names(waitingForDraw(week.list, week.draw))).toEqual(["Fay", "Gus"]);
  });

  test("an empty place in a draw holds nobody", () => {
    const week = { list: list(["Ann", "Bob", "Cat"], [], 0), draw: draw(["Ann", "Bob", "Cat", null]) };

    expect(waitingForDraw(week.list, week.draw)).toEqual([]);
  });

  test("a place left empty is nobody's until a manager gives it: whoever's waiting still waits", () => {
    // Bob left with Eve waiting. The list's cut by the courts would place her, but the draw doesn't.
    const week = {
      list: list(["Ann", "Cat", "Dan", "Eve"], ["Fay"], 1),
      courts: courts(1),
      draw: draw(["Ann", null, "Cat", "Dan"]),
    };

    expect(placeOf(week, player("Ann", "In", 6))).toEqual({ kind: "playing" });
    expect(placeOf(week, player("Eve", "In"))).toEqual({ kind: "waiting", line: 1, played: false });
    expect(placeOf(week, player("Fay", "In"))).toEqual({ kind: "waiting", line: 2, played: false });
  });
  test("someone taken off after a scored round and added back waits, and has played once it's over", () => {
    // Bob played round 1, was taken off, and is back on the list: his place is still empty.
    const week = { list: list(["Ann", "Cat", "Dan", "Bob"], [], 1), courts: courts(1), draw: draw(["Ann", null, "Cat", "Dan"]) };
    const bob = placeOf(week, player("Bob", "In", 1));

    expect(bob).toEqual({ kind: "waiting", line: 1, played: true });
    expect(describePlace(bob, "Started").label).toBe("Waiting: 1st");
    expect(describePlace(bob, "Ended").label).toBe("You played");
  });
});

test("a place is said in a word or two, as the week stands", () => {
  const cases: [Parameters<typeof describePlace>[0], SocialWeekStatus, string][] = [
    [{ kind: "playing" }, "Open", "You're playing"],
    [{ kind: "playing" }, "Started", "You're playing"],
    [{ kind: "playing" }, "Ended", "You played"],
    [{ kind: "waiting", line: 1, played: false }, "Open", "Waiting: 1st"],
    [{ kind: "waiting", line: 2, played: false }, "Open", "Waiting: 2nd"],
    [{ kind: "waiting", line: 3, played: false }, "Started", "Waiting: 3rd"],
    [{ kind: "waiting", line: 11, played: false }, "Open", "Waiting: 11th"],
    [{ kind: "waiting", line: 22, played: false }, "Open", "Waiting: 22nd"],
    [{ kind: "waiting", line: 3, played: false }, "Ended", "Didn't get a place"],
    [{ kind: "filling" }, "Open", "You're in"],
    [{ kind: "filling" }, "Ended", "Didn't get a place"],
    // A week that's off: nobody plays or waits, though the list is kept.
    [{ kind: "playing" }, "Cancelled", "It's off"],
    [{ kind: "waiting", line: 2, played: false }, "Cancelled", "It's off"],
    [{ kind: "filling" }, "Cancelled", "It's off"],
    [{ kind: "maybe" }, "Cancelled", "Maybe"],
    [{ kind: "out" }, "Open", "Out"],
    // No reply is "yet" only while one can still come.
    [{ kind: "none" }, "Upcoming", "No reply yet"],
    [{ kind: "none" }, "Open", "No reply yet"],
    [{ kind: "none" }, "Started", "No reply"],
    [{ kind: "none" }, "Ended", "No reply"],
    [{ kind: "none" }, "Cancelled", "No reply"],
  ];
  for (const [place, status, label] of cases) {
    expect(describePlace(place, status).label, `${JSON.stringify(place)} on a week ${status}`).toBe(label);
  }
});

test("a game's score reads from one side: their games first", () => {
  expect(resultFor({ side1: 6, side2: 4 }, 1)).toBe("Won 6–4");
  expect(resultFor({ side1: 6, side2: 4 }, 2)).toBe("Lost 4–6");
  expect(resultFor({ side1: 3, side2: 6 }, 1)).toBe("Lost 3–6");
  expect(resultFor({ side1: 5, side2: 5 }, 2)).toBe("Drew 5–5");
  expect(resultFor({ side1: 10, side2: 9 }, 1)).toBe("Won 10–9");
});

test("only the river's own courts are in the river, not the singles court beside them", () => {
  const river = { format: "UpAndDownTheRiver" as const, doublesCourts: 2, singlesCourts: 1 };

  expect([1, 2, 3].map((number) => inTheRiver(river, number))).toEqual([true, true, false]);
  // Singles only: the singles courts are the river.
  expect([1, 2, 3].map((number) => inTheRiver({ ...river, doublesCourts: 0, singlesCourts: 2 }, number))).toEqual([true, true, false]);
  expect(inTheRiver({ ...river, format: "FullRedraw" }, 1)).toBe(false);
});

test.describe("a draw that's out of date", () => {
  const week = { format: "FullRedraw" as const, riverStart: null, startTime: "19:00:00", endTime: "21:00:00", roundMinutes: 20 };
  const eight = ["Ann", "Bob", "Cat", "Dan", "Eve", "Fay", "Gus", "Hal"];

  test("says each thing a draw made now would do differently", () => {
    const drawn = draw(eight, { format: "UpAndDownTheRiver", riverStart: "ByLevel", roundCount: 1 });

    expect(whyOutOfDate(week, list(eight.slice(0, 4), eight.slice(4, 6), 1, 1), drawn)).toEqual([
      "It was drawn as up and down the river, by level, and this week's full redraw now.",
      "It has 1 round, and this week has 6 now.",
      "It's on 2 doubles courts, and the list fills 1 doubles court and a singles court now.",
    ]);
  });

  test("says only what differs, and something even when nothing it knows of does", () => {
    const longer = { ...week, endTime: "21:30:00", roundMinutes: 30 };

    expect(whyOutOfDate(longer, list(eight, [], 2), draw(eight))).toEqual(["It has 6 rounds, and this week has 5 now."]);
    expect(whyOutOfDate(week, list(eight, [], 2), draw(eight))).toEqual(["This week's changed since the draw was made."]);
  });

  test("says who'd get a place and who'd wait if it were made again", () => {
    const moves = (nowIn: string[], nowOut: string[]): string | null =>
      whoMovesIfRedrawn({ nowIn: nowIn.map(listEntry), nowOut: nowOut.map(listEntry) });

    expect(moves(["Dee"], ["Ella"])).toBe("Made again, Dee would get a place, and Ella would wait.");
    expect(moves(["Dee", "Flo"], [])).toBe("Made again, Dee and Flo would get a place.");
    expect(moves([], ["Ella", "Gus", "Hal"])).toBe("Made again, Ella, Gus and Hal would wait.");
    expect(moves([], [])).toBeNull();
  });
});

test.describe("Social stats for one week", () => {
  const week = draw(["Alex", "Sam", "Jo", "Pat"]);
  const [alex, sam, jo, pat] = week.places;
  type Game = SocialDraw["rounds"][number]["games"][number];
  const round = (n: number, side1: Game["side1"], side2: Game["side2"], score: [number, number] | null): SocialDraw["rounds"][number] => ({
    round: n,
    startTime: "19:00:00",
    places: week.places,
    placesVersion: 1,
    scored: !!score,
    games: [
      {
        id: String(n),
        court: 1,
        courtNumber: 1,
        singles: side1.length === 1,
        side1,
        side2,
        canScore: false,
        score: score && { side1: score[0], side2: score[1], version: 1 },
      },
    ],
  });

  test("a partner change, a level score and a correction count only the scores now shown", () => {
    const rounds = [
      round(1, [alex, sam], [jo, pat], [6, 4]),
      round(2, [sam, pat], [alex, jo], [5, 3]),
      round(3, [alex, pat], [jo, sam], [4, 4]),
    ];
    const stats = socialWeekStats({ ...week, rounds });
    expect(stats.map((row) => row.place.name)).toEqual(["Sam", "Alex", "Pat", "Jo"]);
    expect(stats[1]).toMatchObject({ played: 3, wins: 1, draws: 1, losses: 1, gamesFor: 13, gamesAgainst: 13, difference: 0 });
    rounds[1] = round(2, [sam, pat], [alex, jo], [2, 6]);
    expect(socialWeekStats({ ...week, rounds })[0]).toMatchObject({ place: alex, played: 3, wins: 2, gamesFor: 16, gamesAgainst: 10 });
  });

  test("a guest result credits the member once without changing the draw", () => {
    const guest = { ...pat, name: "Visitor", playerId: null, guest: true, credit: { playerId: "player-Pat", name: "Pat" } };
    const rounds = [round(1, [alex, guest], [jo, sam], [6, 2]), round(2, [alex, pat], [jo, sam], [4, 4])];
    const rows = socialWeekStats({ ...week, rounds });
    expect(rows).toHaveLength(4);
    expect(rows.find((row) => row.place.name === "Pat")).toMatchObject({ played: 2, wins: 1, draws: 1, place: { guest: false } });
    expect(guest).toMatchObject({ playerId: null, guest: true, name: "Visitor" });
  });

  test("same-name guests stay separate and missing opponents and unscored games do not count", () => {
    const guest = { ...pat, playerId: null, guest: true };
    const other = { ...guest, entryId: "another", place: 2 };
    const empty = draw([null]).places[0];
    const rows = socialWeekStats({
      ...week,
      rounds: [round(1, [guest], [other], [4, 6]), round(2, [guest], [alex], null), round(3, [sam], [empty], [6, 0])],
    });
    expect(rows).toMatchObject([
      { place: other, played: 1, difference: 2 },
      { place: guest, played: 1, difference: -2 },
    ]);
  });
});

test("a week's managers read what they can do with it now", () => {
  expect(weekNow("Open", false, true)).toBe("It's taking replies until it starts. Sort the list, add to it or take anyone off below.");
  expect(weekNow("Started", false, false)).toBe(
    "It's under way, so replies are closed. You can still sort the list, add to it or take anyone off below.",
  );
  expect(weekNow("Started", false, true)).toBe(
    "It's under way, so replies are closed. You can still swap names in the draw, and change the list below.",
  );
  expect(weekNow("Ended", false, true)).toBe("It's been played.");
  expect(weekNow("Open", true, true)).toBe("The social has ended, so this week stays as it is.");
});

test("taking someone off the list says whether they can come back", () => {
  const sam = { name: "Sam Morgan", guest: false, over: false };
  expect(whatTakingOffDoes(sam)).toBe("Sam Morgan comes off this week's list, with no reply. They can reply again, and go to the end.");
  expect(whatTakingOffDoes({ ...sam, over: true })).toBe(
    "Sam Morgan comes off this week's list, with no reply. Replies are closed, so only a manager can put them back.",
  );
  expect(whatTakingOffDoes({ name: "Pat Visitor", guest: true, over: true })).toBe("Pat Visitor comes off this week's list.");
});

test("a move on the list says who gains or loses a place in the draw", () => {
  const down = { name: "Pat", up: false, place: 5, plays: false };
  expect(describeMove(down)).toBe("Pat moved down to place 5, waiting.");
  expect(describeMove({ ...down, gets: "Ella" })).toBe("Pat moved down to place 5, waiting. Ella takes their place in the draw.");
  expect(describeMove({ name: "Ella", up: true, place: 2, plays: true, loses: "Pat" })).toBe(
    "Ella moved up to place 2, playing, and takes Pat's place in the draw.",
  );
});

test("empty places in a draw say who can fill them, to each reader", () => {
  const one = { empty: 1, someoneWaiting: false };
  expect(emptyPlaces({ ...one, reader: "over" })).toBe("A place is empty in every round.");
  expect(emptyPlaces({ ...one, reader: "member" })).toBe("A place is empty in every round. Whoever runs this social fills it.");
  expect(emptyPlaces({ ...one, reader: "manager" })).toBe(
    "A place is empty in every round: nobody's waiting to take it. Once someone's in, you can give it to them.",
  );
  expect(emptyPlaces({ empty: 1, reader: "manager", someoneWaiting: true })).toBe(
    "A place is empty in every round. To fill it, tap it, then someone not in the draw.",
  );
  expect(emptyPlaces({ empty: 2, reader: "member", someoneWaiting: false })).toBe(
    "2 places are empty in every round. Whoever runs this social fills them.",
  );
  expect(emptyPlaces({ empty: 2, reader: "manager", someoneWaiting: false })).toBe(
    "2 places are empty in every round: nobody's waiting to take them. Once someone's in, you can give them one.",
  );
  expect(emptyPlaces({ empty: 2, reader: "manager", someoneWaiting: true })).toBe(
    "2 places are empty in every round. To fill one, tap it, then someone not in the draw.",
  );
});

test("a tap in the draw says what happened, or what to tap next", () => {
  const { gives, swapped, placePicked, waitingPicked } = drawTapWords(false);
  expect(gives({ player: "Ella", holder: "Nia" })).toBe("Done! Ella takes Nia's place, in every round.");
  expect(gives({ player: "Ella", holder: null })).toBe("Done! Ella takes the empty place, in every round.");
  expect(swapped({ first: "Jo", second: "Pat", round: 2 })).toBe("Done! Jo and Pat swapped, in round 2.");
  expect(swapped({ first: null, second: "Pat", round: 2 })).toBe("Done! The empty place and Pat swapped, in round 2.");
  expect(swapped({ first: "Jo", second: null, round: 2 })).toBe("Done! Jo and the empty place swapped, in round 2.");
  expect(placePicked({ name: "Jo", round: 1, someoneWaiting: true })).toBe(
    "Jo picked, in round 1. Now tap who to swap with in round 1, or someone not in the draw.",
  );
  expect(placePicked({ name: null, round: 1, someoneWaiting: false })).toBe(
    "The empty place picked, in round 1. Now tap who to swap with in round 1.",
  );
  expect(waitingPicked("Ella")).toBe("Ella picked. Now tap a name in the draw, and Ella takes that place in every round.");

  const scored = drawTapWords(true);
  expect(scored.gives({ player: "Ella", holder: "Nia" })).toBe("Done! Ella takes Nia's place, in every round without a score.");
  expect(scored.waitingPicked("Ella")).toBe(
    "Ella picked. Now tap a name in the draw, and Ella takes that place in every round without a score.",
  );
});

test("the board's key explains only the marks it shows", () => {
  const { boardKey } = socialDrawWords;
  expect(boardKey({ singles: false, missing: false })).toBe("Numbers are courts.");
  expect(boardKey({ singles: true, missing: false })).toBe("Numbers are courts. S is a singles court.");
  expect(boardKey({ singles: false, missing: true })).toBe("Numbers are courts. ? has no court now.");
  expect(boardKey({ singles: true, missing: true })).toBe("Numbers are courts. S is a singles court. ? has no court now.");
});

test("a week that plays on a closed court asks for another, one or more", () => {
  const { pickCourts, stillPlays } = socialRunningWords;
  expect(`${stillPlays(1)} ${pickCourts(1)}`).toBe("This week still plays on it, unless you pick another. Pick another court");
  expect(`${stillPlays(2)} ${pickCourts(2)}`).toBe("This week still plays on them, unless you pick others. Pick other courts");
});

test("counts read right for one and for more", () => {
  expect([gameCount(1), gameCount(2)]).toEqual(["1 game", "2 games"]);
  expect([listPlannerWords.maybesShown(1), listPlannerWords.maybesShown(2)]).toEqual(["Maybe:", "Maybes:"]);
  expect([weekPillWords.playing({ count: 8, over: false }), weekPillWords.playing({ count: 8, over: true })]).toEqual([
    "8 playing",
    "8 played",
  ]);
});

test("a first game with no court now says only when it starts", () => {
  expect(nextSocialWords.first({ court: 3, time: "19:00" })).toBe("First up: Court 3 at 19:00.");
  expect(nextSocialWords.first({ court: null, time: "19:00" })).toBe("First up at 19:00.");
});
