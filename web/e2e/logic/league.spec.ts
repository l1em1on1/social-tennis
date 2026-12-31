import { expect, test } from "@playwright/test";
import {
  firstPickableDay,
  gameLabel,
  gamesIn,
  isValidCombination,
  labelledSide,
  regularsThen,
  relegate,
  sideNames,
} from "../../src/lib/league";
import { stageCloseWords } from "../../src/words/stage-close";
import { describeManagers, describeScoreFormat, describeStructure } from "../../src/words/league-setup";

/**
 * As RelegationTests (api/tests) writes them: the close screen previews the
 * API's move.
 */
const divisions = (...teams: number[][]): string[][] => teams.map((division) => division.map(String));

test.describe("relegation, as the API's Relegation.Next", () => {
  test("each Division's first goes up and last goes down, the ends of the ladder staying put", () => {
    // 4 up to the bottom of Division 1, 3 down to the top of Division 2; likewise 7 and 6.
    expect(relegate(divisions([1, 2, 3], [4, 5, 6], [7, 8, 9]), [])).toEqual(divisions([1, 2, 4], [3, 5, 7], [6, 8, 9]));
  });

  test("every Division keeps its size, however uneven", () => {
    const next = relegate(divisions([1, 2, 3], [4, 5, 6, 7], [8, 9, 10, 11, 12]), []);

    expect(next).toEqual(divisions([1, 2, 4], [3, 5, 6, 8], [7, 9, 10, 11, 12]));
  });

  test("a middle Division of two loses both its Teams", () => {
    expect(relegate(divisions([1, 2], [3, 4], [5, 6]), [])).toEqual(divisions([1, 3], [2, 5], [4, 6]));
  });

  test("a ladder of one Division moves nobody", () => {
    expect(relegate(divisions([1, 2, 3, 4]), [])).toEqual(divisions([1, 2, 3, 4]));
  });

  test("Teams joining start at the bottom of the bottom Division, after the moves", () => {
    expect(relegate(divisions([1, 2], [3, 4]), ["10", "11"])).toEqual(divisions([1, 3], [2, 4, 10, 11]));
    expect(relegate(divisions([1, 2]), ["10"])).toEqual(divisions([1, 2, 10]));
  });
});

test("everyone in a Division plays everyone else once", () => {
  // LadderTests' counts for Ladder.RoundRobin, and the biggest Division a League takes.
  expect([2, 3, 4, 5, 8].map(gamesIn)).toEqual([1, 3, 6, 10, 28]);
});

test("who runs a League is said by name, never by email", () => {
  const cases: [(string | null)[], string][] = [
    [[], "Run by the club's managers"],
    [["Ada"], "Run by Ada"],
    [["Ada", "Bo"], "Run by Ada and Bo"],
    [["Ada", "Bo", "Cy"], "Run by Ada, Bo and Cy"],
    [[null], "Run by a manager"],
    [["Ada", null], "Run by Ada and a manager"],
    // Two with no Player in the Club read the same: counted, after the names.
    [[null, null], "Run by 2 managers"],
    [[null, "Ada", null], "Run by Ada and 2 managers"],
  ];
  for (const [names, said] of cases) {
    expect(describeManagers(names.map((name) => ({ name }))), JSON.stringify(names)).toBe(said);
  }
});

test("a Score format is said in words, the tiebreak one game short of the Set", () => {
  const format = (gamesPerSet: number, setsPerGame: number, matchTiebreakDecider: boolean): string =>
    describeScoreFormat({ gamesPerSet, setsPerGame, matchTiebreakDecider });

  expect(format(6, 1, false)).toBe("One set of 6, tiebreak at 5–5");
  expect(format(9, 1, false)).toBe("One set of 9, tiebreak at 8–8");
  expect(format(6, 3, false)).toBe("Best of 3 sets of 6, tiebreak at 5–5");
  expect(format(6, 3, true)).toBe("Best of 3 sets of 6, tiebreak at 5–5, match tiebreak decider");
  // One set has no decider to play, whatever the flag says.
  expect(format(6, 1, true)).toBe("One set of 6, tiebreak at 5–5");
});

test("a League's structure is said in a line", () => {
  const weeks = (count: number): { count: number; unit: "Weeks" } => ({ count, unit: "Weeks" });
  const months = (count: number): { count: number; unit: "Months" } => ({ count, unit: "Months" });

  expect(describeStructure({ structure: "Knockout", stageRoll: null, stageLength: weeks(2) })).toBe("Knockout · 2 weeks a round");
  expect(describeStructure({ structure: "Knockout", stageRoll: null, stageLength: weeks(1) })).toBe("Knockout · 1 week a round");
  expect(describeStructure({ structure: "Knockout", stageRoll: null, stageLength: months(1) })).toBe("Knockout · calendar month a round");
  expect(describeStructure({ structure: "Divisional", stageRoll: "Automatic", stageLength: months(1) })).toBe(
    "Divisional · calendar month Stages · closes automatically",
  );
  expect(describeStructure({ structure: "Divisional", stageRoll: "Manual", stageLength: months(2), divisionSize: 4 })).toBe(
    "Divisional · Divisions of 4 · 2 months Stages · Manager closes",
  );
  // Bonus points are said; Standard isn't.
  expect(
    describeStructure({
      structure: "Divisional",
      stageRoll: "Automatic",
      stageLength: weeks(6),
      divisionSize: 5,
      standingsMode: "BonusPoints",
    }),
  ).toBe("Divisional · Divisions of 5 · Bonus points · 6 weeks Stages · closes automatically");
  expect(
    describeStructure({
      structure: "Divisional",
      stageRoll: "Manual",
      stageLength: weeks(6),
      divisionSize: null,
      standingsMode: "Standard",
    }),
  ).toBe("Divisional · 6 weeks Stages · Manager closes");
});

test("the close screen says whether the Stage has ended or closes early", () => {
  const dates = { dates: "1–30 Nov 2026", end: "30 Nov 2026" };
  expect(stageCloseWords.dates({ ...dates, heldUp: true })).toBe("1–30 Nov 2026. It ended on 30 Nov 2026.");
  expect(stageCloseWords.dates({ ...dates, heldUp: false })).toBe("1–30 Nov 2026. It runs to 30 Nov 2026: closing early is fine.");
});

test("only Foursomes in a Knockout is a pair the setup form refuses", () => {
  expect(isValidCombination("Foursomes", "Knockout")).toBe(false);
  expect(isValidCombination("Foursomes", "Divisional")).toBe(true);
  expect(isValidCombination("SinglesMen", "Knockout")).toBe(true);
  expect(isValidCombination("DoublesMix", "Divisional")).toBe(true);
});

const NAMES: Record<string, string> = { a: "Ann", b: "Bob", c: "Cat", d: "Dan", t: "Tom Reid", o: "Omar Ali" };
const name = (teamId: string): string => NAMES[teamId] ?? teamId;

test.describe("a Game in words", () => {
  const teams = { firstTeamId: "t", secondTeamId: "o" };
  const foursomes = { firstTeamId: "a", firstPartnerTeamId: "b", secondTeamId: "c", secondPartnerTeamId: "d" };

  test("a Team Game keeps the ladder's order, whoever reads it", () => {
    expect(gameLabel(teams, name)).toBe("Tom Reid v Omar Ali");
    expect(sideNames(teams, name, ["o"])).toEqual(["Tom Reid", "Omar Ali"]);
    expect(labelledSide(teams, ["o"])).toBe(1);
    expect(gameLabel({ ...teams, firstPartnerTeamId: null, secondPartnerTeamId: null }, name)).toBe("Tom Reid v Omar Ali");
  });

  test("a Foursomes Game names each pair, a Player's own pair first and them first in it", () => {
    const cases: [string[], string, 1 | 2][] = [
      [[], "Ann & Bob v Cat & Dan", 1],
      [["a"], "Ann & Bob v Cat & Dan", 1],
      [["b"], "Bob & Ann v Cat & Dan", 1],
      [["c"], "Cat & Dan v Ann & Bob", 2],
      [["d"], "Dan & Cat v Ann & Bob", 2],
      // Someone on neither Side reads it as drawn.
      [["x"], "Ann & Bob v Cat & Dan", 1],
      // A member with a Player on each Side: Side 1 stays first.
      [["b", "d"], "Bob & Ann v Dan & Cat", 1],
    ];
    for (const [mine, label, side] of cases) {
      expect(sideNames(foursomes, name, mine).join(" v "), `as ${mine.join("+") || "anyone"}`).toBe(label);
      // The score is shown from the Side named first (formatSets).
      expect(labelledSide(foursomes, mine), `as ${mine.join("+") || "anyone"}`).toBe(side);
    }
  });
});

test.describe("a Game's Teams, named as it was played", () => {
  const pairs: Record<string, string[]> = { t1: ["Ann", "Gus"], t2: ["Cat", "Dan"] };
  const teamName = (teamId: string): string => (pairs[teamId] ?? [teamId]).join(" & ");
  const players = (teamId: string): string[] => pairs[teamId] ?? [];
  const game = { firstTeamId: "t1", secondTeamId: "t2" };

  test("a pair changed since the Game keeps the regulars who played it", () => {
    const then = regularsThen(
      {
        ...game,
        regulars: [
          ["Ann", "Bob"],
          ["Cat", "Dan"],
        ],
      },
      teamName,
      players,
    );

    expect(gameLabel(game, then)).toBe("Ann & Bob v Cat & Dan");
  });

  test("a pair as it is now keeps its name's order, whatever order the regulars came in", () => {
    const then = regularsThen(
      {
        ...game,
        regulars: [
          ["Gus", "Ann"],
          ["Dan", "Cat"],
        ],
      },
      teamName,
      players,
    );

    expect([then("t1"), then("t2")]).toEqual(["Ann & Gus", "Cat & Dan"]);
  });

  test("a Game still to play, or with no regulars for a Side, is named as the Teams are now", () => {
    expect(regularsThen({ ...game, regulars: null }, teamName, players)).toBe(teamName);
    expect(regularsThen(game, teamName, players)).toBe(teamName);
    expect(regularsThen({ ...game, regulars: [[], ["Cat", "Eve"]] }, teamName, players)("t1")).toBe("Ann & Gus");
  });

  test("a Foursomes Side, two Teams of one, is never renamed", () => {
    const foursomes = { firstTeamId: "a", firstPartnerTeamId: "b", secondTeamId: "c", secondPartnerTeamId: "d" };
    const then = regularsThen({ ...foursomes, regulars: [["Zed"], ["Yan"]] }, name, () => []);

    expect(gameLabel(foursomes, then)).toBe("Ann & Bob v Cat & Dan");
  });
});

test("the first day to pick in a Stage is today, or the Stage's first day if that's later", () => {
  expect(firstPickableDay("2026-12-15", "2026-12-01")).toBe("2026-12-15");
  expect(firstPickableDay("2026-12-15", "2026-12-15")).toBe("2026-12-15");
  expect(firstPickableDay("2026-12-15", "2027-01-01")).toBe("2027-01-01");
  // Across a year's end the later date still wins: dates compare as text only because they're YYYY-MM-DD.
  expect(firstPickableDay("2027-01-02", "2026-12-28")).toBe("2027-01-02");
});
