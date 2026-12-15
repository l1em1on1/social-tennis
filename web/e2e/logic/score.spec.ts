import { expect, test } from "@playwright/test";
import {
  atTiebreak,
  checkScore,
  entryOf,
  formatInstant,
  formatSet,
  formatSets,
  isMatchTiebreak,
  recordedSet,
  setsToSend,
  shownSets,
  type ScoreFormat,
  type ScoreSet,
  type SetEntry,
  type Side,
} from "../../src/lib/score";

/**
 * The entry screen's hints give the API's answers: these tables are ScoreRulesTests' (api/tests), case for case and
 * message for message. Change both together.
 */
const FORMATS = {
  "one set of 6": { gamesPerSet: 6, setsPerGame: 1, matchTiebreakDecider: false },
  "one set of 9": { gamesPerSet: 9, setsPerGame: 1, matchTiebreakDecider: false },
  "best of 3": { gamesPerSet: 6, setsPerGame: 3, matchTiebreakDecider: false },
  "best of 3, match tiebreak": { gamesPerSet: 6, setsPerGame: 3, matchTiebreakDecider: true },
} satisfies Record<string, ScoreFormat>;
type FormatName = keyof typeof FORMATS;

/** "6-4 6-5(7-3)": Sets, Side 1's games first, with both Sides' tiebreak points in brackets. */
const sets = (score: string): ScoreSet[] =>
  score
    .split(" ")
    .filter(Boolean)
    .map((set) => {
      const [games, points] = set.replace(")", "").split("(");
      const [first, second] = games.split("-").map(Number);
      const [firstTiebreak, secondTiebreak] = points ? points.split("-").map(Number) : [null, null];
      return { first, second, firstTiebreak, secondTiebreak };
    });

const check = (format: FormatName, score: string, retirementWinner: Side | null = null) =>
  checkScore(FORMATS[format], sets(score), retirementWinner);

test("a finished Game is won by the Side that won the Sets it needed", () => {
  const cases: [FormatName, string, Side][] = [
    ["one set of 6", "6-0", 1],
    ["one set of 6", "4-6", 2],
    ["one set of 6", "6-5(7-5)", 1],
    ["one set of 6", "5-6(8-10)", 2],
    ["one set of 6", "6-5(7-0)", 1],
    ["one set of 9", "9-7", 1],
    ["one set of 9", "8-9(4-7)", 2],
    ["best of 3", "6-4 6-3", 1],
    ["best of 3", "6-4 3-6 2-6", 2],
    ["best of 3", "6-5(9-7) 3-6 6-0", 1],
    ["best of 3, match tiebreak", "6-4 3-6 10-7", 1],
    ["best of 3, match tiebreak", "6-4 3-6 12-14", 2],
    ["best of 3, match tiebreak", "6-1 6-2", 1],
  ];
  for (const [format, score, winner] of cases) {
    expect(check(format, score), `${format}: ${score}`).toEqual({ ok: true, winner });
  }
});

test("a Score the format doesn't allow says why and where", () => {
  const cases: [FormatName, string, string, string][] = [
    // A set ends at its games, and at one short apiece it goes to a tiebreak.
    ["one set of 6", "7-5", "sets[0]", "A set ends at 6 games."],
    ["one set of 6", "6-6", "sets[0]", "6–6 can't happen: at 5–5 the set goes to a tiebreak."],
    ["one set of 6", "6-5", "sets[0]", "A 6–5 set was won on a tiebreak at 5–5: enter its points."],
    ["one set of 9", "9-8", "sets[0]", "A 9–8 set was won on a tiebreak at 8–8: enter its points."],
    ["one set of 6", "5-5", "sets[0]", "At 5–5 the set goes to a tiebreak: enter its points."],
    ["one set of 6", "5-3", "sets[0]", "A set ends at 6 games, or 6–5 on a tiebreak."],
    // Tiebreak points go with a 6–5 set only, and must have won it.
    ["one set of 6", "6-4(7-5)", "sets[0]", "Only a set won 6–5 has tiebreak points."],
    ["one set of 6", "6-5(5-7)", "sets[0]", "The side that won the tiebreak wins the set."],
    ["one set of 6", "6-5(6-4)", "sets[0]", "A tiebreak is first to 7 points."],
    ["one set of 6", "6-5(7-6)", "sets[0]", "A tiebreak needs a 2-point lead, like 7–5 or 8–6."],
    ["one set of 6", "6-5(10-6)", "sets[0]", "Past 7, a tiebreak ends as soon as someone is 2 points clear."],
    ["one set of 6", "5-5(7-5)", "sets[0]", "A finished tiebreak wins the set 6–5."],
    // A match tiebreak is first to 10, 2 clear, and only where the League plays one.
    ["best of 3, match tiebreak", "6-4 3-6 6-3", "sets[2]", "A match tiebreak is first to 10 points."],
    ["best of 3, match tiebreak", "6-4 3-6 10-9", "sets[2]", "A match tiebreak needs a 2-point lead, like 10–8 or 11–9."],
    ["best of 3, match tiebreak", "6-4 3-6 13-9", "sets[2]", "Past 10, a match tiebreak ends as soon as someone is 2 points clear."],
    [
      "best of 3, match tiebreak",
      "6-4 3-6 10-7(7-5)",
      "sets[2]",
      "A match tiebreak's points are its score: it has no tiebreak of its own.",
    ],
    ["best of 3", "6-4 3-6 10-7", "sets[2]", "A set ends at 6 games."],
    // As many sets as it takes: a third only at one set all.
    ["one set of 6", "6-4 6-3", "sets", "This league plays one set."],
    ["best of 3", "6-4 6-3 6-2", "sets[2]", "The game was already won: there's no set after that."],
    ["best of 3", "6-4 3-6 6-2 6-1", "sets", "This league plays best of three sets."],
    ["best of 3", "6-4", "sets", "The game isn't finished: enter the rest of the sets, or record a retirement."],
    ["best of 3", "6-4 3-6", "sets", "The game isn't finished: enter the rest of the sets, or record a retirement."],
    ["best of 3", "", "sets", "Enter the score of each set."],
  ];
  for (const [format, score, field, message] of cases) {
    expect(check(format, score), `${format}: ${score}`).toEqual({ ok: false, field, message });
  }
});

test("a tiebreak past its target ends at 2 clear, no sooner and no later", () => {
  // The edges either side of the tables above: 3 clear is fine at the target, and too many past it.
  const past7 = "Past 7, a tiebreak ends as soon as someone is 2 points clear.";
  const past10 = "Past 10, a match tiebreak ends as soon as someone is 2 points clear.";

  expect(check("one set of 6", "6-5(7-4)")).toEqual({ ok: true, winner: 1 });
  expect(check("one set of 6", "6-5(8-6)")).toEqual({ ok: true, winner: 1 });
  expect(check("one set of 6", "6-5(9-6)")).toEqual({ ok: false, field: "sets[0]", message: past7 });
  expect(check("best of 3, match tiebreak", "6-4 3-6 10-0")).toEqual({ ok: true, winner: 1 });
  expect(check("best of 3, match tiebreak", "6-4 3-6 9-11")).toEqual({ ok: true, winner: 2 });
  expect(check("best of 3, match tiebreak", "6-4 3-6 12-9")).toEqual({ ok: false, field: "sets[2]", message: past10 });
});

test("a Retirement keeps the Sets as they stood and is won by the declared Side", () => {
  const cases: [FormatName, string, Side][] = [
    ["one set of 6", "4-2", 2],
    ["one set of 6", "0-0", 1],
    ["one set of 6", "5-5", 1],
    ["one set of 6", "5-5(4-3)", 2],
    ["one set of 6", "5-5(7-7)", 1],
    ["best of 3", "6-4", 2],
    ["best of 3", "6-4 2-1", 2],
    ["best of 3", "6-4 3-6 1-0", 1],
    ["best of 3, match tiebreak", "6-4 3-6 8-5", 2],
    ["best of 3, match tiebreak", "6-4 3-6 10-10", 2],
  ];
  for (const [format, score, winner] of cases) {
    expect(check(format, score, winner), `${format}: ${score}`).toEqual({ ok: true, winner });
  }
});

test("a Retirement can only leave its last Set unfinished", () => {
  const cases: [FormatName, string, string, string][] = [
    ["one set of 6", "6-2", "sets", "These sets finish the game, so it wasn't a retirement."],
    ["best of 3", "6-4 6-3", "sets", "These sets finish the game, so it wasn't a retirement."],
    ["best of 3", "6-4 6-3 1-0", "sets[2]", "The game was already won: there's no set after that."],
    ["one set of 6", "7-5", "sets[0]", "A set ends at 6 games."],
    ["one set of 6", "6-5", "sets[0]", "A 6–5 set was won on a tiebreak at 5–5: enter its points."],
    ["best of 3", "2-1 6-4", "sets[0]", "A set ends at 6 games, or 6–5 on a tiebreak."],
    ["one set of 6", "5-5(7-5)", "sets[0]", "A finished tiebreak wins the set 6–5."],
    ["one set of 6", "5-5(10-6)", "sets[0]", "Past 7, a tiebreak ends as soon as someone is 2 points clear."],
    ["best of 3, match tiebreak", "6-4 3-6 14-9", "sets[2]", "Past 10, a match tiebreak ends as soon as someone is 2 points clear."],
  ];
  for (const [format, score, field, message] of cases) {
    expect(check(format, score, 1), `${format}: ${score}`).toEqual({ ok: false, field, message });
  }
});

test("a Retirement needs both tiebreak points or neither", () => {
  const oneSided: ScoreSet = { first: 5, second: 5, firstTiebreak: 3, secondTiebreak: null };

  expect(checkScore(FORMATS["one set of 6"], [oneSided], 1)).toEqual({
    ok: false,
    field: "sets[0]",
    message: "Enter both sides' tiebreak points.",
  });
});

test("only the third Set of a best of three that allows it is a Match Tiebreak", () => {
  const oneSetWithDecider: ScoreFormat = { gamesPerSet: 6, setsPerGame: 1, matchTiebreakDecider: true };
  for (const [index, matchTiebreak] of [
    [0, false],
    [1, false],
    [2, true],
  ] as const) {
    expect(isMatchTiebreak(FORMATS["best of 3, match tiebreak"], index)).toBe(matchTiebreak);
    expect(isMatchTiebreak(FORMATS["best of 3"], index)).toBe(false);
    expect(isMatchTiebreak(oneSetWithDecider, index)).toBe(false);
  }
});

/** "5-5(7-3)": a Set on the entry screen, the tiebreak's points beside its games. */
const entry = (text: string): SetEntry => {
  const [{ first, second, firstTiebreak, secondTiebreak }] = sets(text);
  return { first, second, firstPoints: firstTiebreak ?? 0, secondPoints: secondTiebreak ?? 0 };
};
const entries = (score: string) => score.split(" ").map(entry);

test("the entry screen asks for tiebreak points at 5–5 and at 6–5 either way, but never in a Match Tiebreak", () => {
  const cases: [FormatName, string, number, boolean][] = [
    ["one set of 6", "5-5", 0, true],
    ["one set of 6", "6-5", 0, true],
    ["one set of 6", "5-6", 0, true],
    ["one set of 6", "5-4", 0, false],
    ["one set of 6", "6-4", 0, false],
    ["one set of 6", "6-6", 0, false],
    ["one set of 9", "8-8", 0, true],
    ["one set of 9", "5-5", 0, false],
    ["best of 3", "5-5", 2, true],
    ["best of 3, match tiebreak", "5-5", 1, true],
    ["best of 3, match tiebreak", "5-5", 2, false],
  ];
  for (const [format, games, index, asked] of cases) {
    expect(atTiebreak(FORMATS[format], entry(games), index), `${format}: ${games} in set ${index + 1}`).toBe(asked);
  }
});

test("an entry is recorded as the Set it makes: a finished tiebreak at 5–5 is 6–5 to its winner", () => {
  const cases: [string, string][] = [
    // A finished tiebreak wins the Set by a game, with its points.
    ["5-5(7-3)", "6-5(7-3)"],
    ["5-5(6-8)", "5-6(6-8)"],
    ["5-5(12-10)", "6-5(12-10)"],
    // An unfinished one keeps the games level, for a Retirement or the rules' hint.
    ["5-5(6-5)", "5-5(6-5)"],
    ["5-5(7-6)", "5-5(7-6)"],
    // One that ran on too long isn't finished either: the rules say why.
    ["5-5(10-6)", "5-5(10-6)"],
    // No points yet: none recorded.
    ["5-5", "5-5"],
    ["6-5", "6-5"],
    // At 6–5 the points go with the games as they are, whoever they favour.
    ["6-5(7-4)", "6-5(7-4)"],
    ["6-5(4-7)", "6-5(4-7)"],
    // Points left over from a tiebreak score the entry has moved off are dropped.
    ["6-4(7-5)", "6-4"],
    ["3-2(1-0)", "3-2"],
  ];
  for (const [entered, recorded] of cases) {
    expect(recordedSet(FORMATS["one set of 6"], entry(entered), 0), entered).toEqual(sets(recorded)[0]);
  }
  // A Match Tiebreak's points are its games, so any points beside them are dropped.
  expect(recordedSet(FORMATS["best of 3, match tiebreak"], entry("5-5(7-3)"), 2)).toEqual(sets("5-5")[0]);
  expect(recordedSet(FORMATS["one set of 9"], entry("8-8(3-7)"), 0)).toEqual(sets("8-9(3-7)")[0]);
});

test("the entry screen shows a third Set only at one set all", () => {
  const cases: [FormatName, string, number][] = [
    ["one set of 6", "6-4 0-0 0-0", 1],
    ["best of 3", "0-0 0-0 0-0", 2],
    ["best of 3", "6-4 0-0 0-0", 2],
    ["best of 3", "6-4 6-3 0-0", 2],
    ["best of 3", "6-4 3-6 0-0", 3],
    ["best of 3", "4-6 6-3 0-0", 3],
    // A tiebreak entered at 5–5 wins its Set, so it counts.
    ["best of 3", "5-5(7-3) 2-6 0-0", 3],
    ["best of 3", "5-5(6-5) 2-6 0-0", 2],
    // An unfinished or impossible Set has no winner yet.
    ["best of 3", "6-4 3-5 0-0", 2],
    ["best of 3", "6-4 6-7 0-0", 2],
    ["best of 3, match tiebreak", "6-4 3-6 0-0", 3],
  ];
  for (const [format, score, shown] of cases) {
    expect(shownSets(FORMATS[format], entries(score)), `${format}: ${score}`).toBe(shown);
  }
});

test("the Sets sent are those shown, less any untouched ones after the first", () => {
  const cases: [FormatName, string, string][] = [
    ["one set of 6", "6-4 3-3 0-0", "6-4"],
    ["best of 3", "0-0 0-0 0-0", "0-0"],
    ["best of 3", "6-4 0-0 0-0", "6-4"],
    ["best of 3", "6-4 6-3 0-0", "6-4 6-3"],
    // A third Set typed before the second changed isn't shown, so isn't sent.
    ["best of 3", "6-4 6-3 6-1", "6-4 6-3"],
    ["best of 3", "6-4 3-6 0-0", "6-4 3-6"],
    ["best of 3", "5-5(7-3) 3-6 4-6", "6-5(7-3) 3-6 4-6"],
    // An untouched Set between two played ones is kept: the rules point at it.
    ["best of 3", "0-0 6-3 0-0", "0-0 6-3"],
    ["best of 3, match tiebreak", "6-4 3-6 10-8", "6-4 3-6 10-8"],
  ];
  for (const [format, score, sent] of cases) {
    expect(setsToSend(FORMATS[format], entries(score)), `${format}: ${score}`).toEqual(sets(sent));
  }
});

test("what the entry screen sends for a played Game, the rules accept", () => {
  const bestOf3 = FORMATS["best of 3"];

  expect(checkScore(bestOf3, setsToSend(bestOf3, entries("5-5(7-3) 3-6 5-5(4-7)")), null)).toEqual({ ok: true, winner: 2 });
});

test("a recorded Set goes back on the entry screen as it was recorded, and is recorded the same again", () => {
  const oneSetOf6 = FORMATS["one set of 6"];
  const cases: [string, SetEntry][] = [
    ["6-4", { first: 6, second: 4, firstPoints: 0, secondPoints: 0 }],
    ["5-6(3-7)", { first: 5, second: 6, firstPoints: 3, secondPoints: 7 }],
    ["5-5(4-3)", { first: 5, second: 5, firstPoints: 4, secondPoints: 3 }],
  ];
  for (const [recorded, shown] of cases) {
    const [set] = sets(recorded);
    expect(entryOf(set), recorded).toEqual(shown);
    expect(recordedSet(oneSetOf6, entryOf(set), 0), recorded).toEqual(set);
  }
  // The API's integers can come as text, and a Set from an older client may leave the points out.
  expect(entryOf({ first: "6", second: "5", firstTiebreak: "7", secondTiebreak: "2" })).toEqual(entry("6-5(7-2)"));
  expect(entryOf({ first: 6, second: 2 } as Parameters<typeof entryOf>[0])).toEqual(entry("6-2"));
});

test("a Set reads 6–4, 6–5(4) with the loser's tiebreak points, and [10–7] for a Match Tiebreak", () => {
  const set = (text: string, matchTiebreak = false) => ({ ...sets(text)[0], matchTiebreak });

  expect(formatSet(set("6-4"))).toBe("6–4");
  expect(formatSet(set("6-5(7-4)"))).toBe("6–5(4)");
  expect(formatSet(set("5-6(8-10)"))).toBe("5–6(8)");
  expect(formatSet(set("6-5(7-0)"))).toBe("6–5(0)");
  expect(formatSet(set("10-7", true))).toBe("[10–7]");
  expect(formatSet({ first: "6", second: "5", firstTiebreak: "7", secondTiebreak: "3", matchTiebreak: false })).toBe("6–5(3)");
  // A Retirement's unfinished tiebreak: the lower points, as for a finished one.
  expect(formatSet(set("5-5(4-3)"))).toBe("5–5(3)");
});

test("a Score reads from Side 1's side, or flipped for a line that names Side 2 first", () => {
  const score = [
    { ...sets("6-5(7-4)")[0], matchTiebreak: false },
    { ...sets("3-6")[0], matchTiebreak: false },
    { ...sets("10-12")[0], matchTiebreak: true },
  ];

  expect(formatSets(score)).toBe("6–5(4) 3–6 [10–12]");
  expect(formatSets(score, 2)).toBe("5–6(4) 6–3 [12–10]");
  expect(formatSets([])).toBe("");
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
