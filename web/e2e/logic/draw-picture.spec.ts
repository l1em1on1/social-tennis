import { expect, test } from "@playwright/test";
import { RIVER_SCORED_DRAW, CLUB_NIGHT_DRAW, EMPTY_PLACE_DRAW } from "../../src/components/social-story-data";
import { pictureOf } from "../../src/lib/draw-picture";

test("a picture has every round with games, and nothing of a player but their name", () => {
  const picture = pictureOf("Club Night", "Thursday", CLUB_NIGHT_DRAW)!;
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
  const places = pictureOf("Club Night", "Thursday", EMPTY_PLACE_DRAW)!.rounds.flatMap(({ games }) =>
    games.flatMap(({ side1, side2 }) => [...side1, ...side2]),
  );
  expect(places).toContain("an empty place");

  const scored = pictureOf("River", "Thursday", RIVER_SCORED_DRAW)!.rounds.flatMap(({ games }) => games.filter(({ score }) => score));
  expect(scored.length).toBeGreaterThan(0);
  for (const { score, winner } of scored) {
    const [side1, side2] = score!.split("–").map(Number);
    expect(winner).toBe(side1 > side2 ? 1 : side1 < side2 ? 2 : null);
  }
});

test("there's no picture without a draw, or before its first game", () => {
  expect(pictureOf("Club Night", "Thursday", null)).toBeNull();
  expect(pictureOf("Club Night", "Thursday", { rounds: [{ ...CLUB_NIGHT_DRAW.rounds[0], games: [] }] })).toBeNull();
});
