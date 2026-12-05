import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import { SocialScores } from "./social-scores";
import { CLUB_NIGHT_DRAW, CLUB_NIGHT_COURTS_DRAW, RIVER_PLAYED_DRAW, RIVER_SCORED_DRAW } from "./social-story-data";

const meta = {
  title: "Socials/SocialScores",
  component: SocialScores,
  // Friday Mornings' last week, played with every score in.
  args: { date: "2026-11-13", draw: RIVER_PLAYED_DRAW },
  // On a card's surface, as the draw's card puts it.
  decorators: [
    (Story) => (
      <div className="rounded-md bg-surface p-4 shadow-card">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof SocialScores>;
export default meta;
type Story = StoryObj<typeof meta>;

/**
 * A game's scoreboard, as heard: the table by its round and court, then each side's names (the winner's with "won")
 * and its games.
 */
async function expectBoard(table: HTMLElement, name: string, sides: [string, string][]) {
  await expect(table).toHaveAccessibleName(name);
  const heard = within(table).getAllByRole("rowheader");
  const games = within(table).getAllByRole("cell");
  await expect(heard).toHaveLength(sides.length);
  for (const [index, [side, won]] of sides.entries()) {
    await expect(heard[index]).toHaveAccessibleName(side);
    await expect(games[index]).toHaveTextContent(won);
  }
}

/**
 * Every game's score, round by round (#16, PR 7): each game a scoreboard, as a League's Game is (the owner's review of
 * #349), a side a row, partners one above the other, and the winner's side bold, with a tick.
 */
export const EveryScore: Story = {
  play: async ({ canvas }) => {
    const section = canvas.getByRole("region", { name: "Scores" });
    await expect(
      within(section)
        .getAllByRole("heading", { level: 4 })
        .map((heading) => heading.textContent),
    ).toEqual(["Round 1 · 10:00", "Round 2 · 10:20", "Round 3 · 10:40", "Round 4 · 11:00", "Round 5 · 11:20", "Round 6 · 11:40"]);
    await expectBoard(within(section).getByRole("table", { name: "Round 2, Court 1" }), "Round 2, Court 1", [
      ["Alex Morgan and Ella Grant", "3"],
      ["Nia Brooks and Sam Morgan won", "6"],
    ]);
    const [lost, won] = within(canvas.getByRole("table", { name: "Round 2, Court 1" }))
      .getAllByRole("row")
      .slice(1);
    await expect(won).toHaveClass("font-bold");
    await expect(lost).toHaveClass("text-fg-muted");
    // Partners one above the other: no name shares a line with another.
    await expect(within(won).getByText("Sam Morgan").getBoundingClientRect().top).toBeGreaterThan(
      within(won).getByText("Nia Brooks").getBoundingClientRect().top,
    );
  },
};

/** Under way: a game without its score yet has a dash for each side, heard as "no score yet", and nobody's bold. */
export const SomeStillToCome: Story = {
  args: { date: "2026-11-20", draw: RIVER_SCORED_DRAW },
  play: async ({ canvas }) => {
    const table = canvas.getByRole("table", { name: "Round 2, Court 1" });
    await expect(
      within(table)
        .getAllByRole("cell")
        .map((cell) => cell.textContent),
    ).toEqual(["–no score yet", "–no score yet"]);
    await expect(
      within(table)
        .getAllByRole("row")
        .filter((row) => row.matches(".font-bold, .text-fg-muted")),
    ).toEqual([]);
  },
};

/** Courts by their numbers at the club, and a singles court, said as the draw says them (#352). */
export const ClubCourts: Story = {
  args: {
    draw: {
      ...CLUB_NIGHT_COURTS_DRAW,
      rounds: CLUB_NIGHT_COURTS_DRAW.rounds.map((round) => ({
        ...round,
        games: round.games.map((game, index) => ({ ...game, score: { side1: 6, side2: index + 2, version: 1 } })),
      })),
    },
  },
  play: async ({ canvas }) => {
    await expectBoard(canvas.getByRole("table", { name: "Round 1, Court 4 · singles" }), "Round 1, Court 4 · singles", [
      ["Ella Grant won", "6"],
      ["Chris Lee", "3"],
    ]);
  },
};

/** No score in yet: nothing to show, so nothing is. */
export const NoScoresYet: Story = {
  args: { draw: CLUB_NIGHT_DRAW },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector("section")).toBeNull();
  },
};
