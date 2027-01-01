import { expect, test } from "@playwright/test";
import { RIVER_SCORED_DRAW, CLUB_NIGHT_DRAW, EMPTY_PLACE_DRAW } from "../../src/components/social-story-data";
import { pictureOf } from "../../src/lib/draw-picture";

type Week = Parameters<typeof pictureOf>[0];

const week = (draw: Week["draw"], status: Week["status"] = "Open"): Week => ({
  socialName: "Club Night",
  date: "2026-11-26",
  startTime: "19:00:00",
  endTime: "21:00:00",
  status,
  draw,
});

test("a picture has every round with games, and nothing of a player but their name", () => {
  const picture = pictureOf(week(CLUB_NIGHT_DRAW))!;
  expect(picture).toMatchObject({ title: "Club Night", when: "Thursday 26 November 2026 · 19:00–21:00" });
  expect(picture.rounds.map(({ round }) => round)).toEqual(CLUB_NIGHT_DRAW.rounds.map(({ round }) => round));
  const [game] = CLUB_NIGHT_DRAW.rounds[0].games;
  expect(picture.rounds[0].games[0]).toEqual({
    court: `Court ${game.courtNumber}`,
    side1: game.side1.map(({ name }) => name),
    side2: game.side2.map(({ name }) => name),
    score: null,
    winner: null,
  });
});

test("a picture says an empty place, and who won", () => {
  const places = pictureOf(week(EMPTY_PLACE_DRAW))!.rounds.flatMap(({ games }) =>
    games.flatMap(({ side1, side2 }) => [...side1, ...side2]),
  );
  expect(places).toContain("an empty place");

  const scored = pictureOf(week(RIVER_SCORED_DRAW))!.rounds.flatMap(({ games }) => games.filter(({ score }) => score));
  expect(scored.length).toBeGreaterThan(0);
  for (const { score, winner } of scored) {
    const [side1, side2] = score!.split("–").map(Number);
    expect(winner).toBe(side1 > side2 ? 1 : side1 < side2 ? 2 : null);
  }
});

test("there's no picture without a draw, or before its first game", () => {
  expect(pictureOf(week(null))).toBeNull();
  expect(pictureOf(week({ rounds: [{ ...CLUB_NIGHT_DRAW.rounds[0], games: [] }] }))).toBeNull();
});

test("a week that's off keeps its draw, but there's no picture of it", () => {
  expect(pictureOf(week(CLUB_NIGHT_DRAW, "Cancelled"))).toBeNull();
});
