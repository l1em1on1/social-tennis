import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import { SocialScores } from "./social-scores";
import { CLUB_NIGHT_DRAW, NAMED_COURTS_DRAW, RIVER_PLAYED_DRAW, RIVER_SCORED_DRAW } from "./social-story-data";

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
 * Every game's score, round by round (#16, PR 7): each game its court, then each side by name with the score between
 * them. No table: nothing ranks a Social.
 */
export const EveryScore: Story = {
  play: async ({ canvas }) => {
    const section = canvas.getByRole("region", { name: "Scores" });
    await expect(
      within(section)
        .getAllByRole("heading", { level: 4 })
        .map((heading) => heading.textContent),
    ).toEqual(["Round 1 · 10:00", "Round 2 · 10:20", "Round 3 · 10:40", "Round 4 · 11:00", "Round 5 · 11:20", "Round 6 · 11:40"]);
    await expect(within(section).getByRole("list", { name: "Round 2 · 10:20" })).toHaveTextContent(
      "Court 1Alex Morgan & Ella Grant 3–6 Nia Brooks & Sam Morgan",
    );
    await expect(canvas.queryByRole("table")).toBeNull();
  },
};

/** Under way: a game without its score yet says so. */
export const SomeStillToCome: Story = {
  args: { date: "2026-11-20", draw: RIVER_SCORED_DRAW },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("list", { name: "Round 2 · 10:20" })).toHaveTextContent("· no score yet");
  },
};

/** Courts by name, and a singles court, said as the draw says them (#120). */
export const NamedCourts: Story = {
  args: {
    draw: {
      ...NAMED_COURTS_DRAW,
      rounds: NAMED_COURTS_DRAW.rounds.map((round) => ({
        ...round,
        games: round.games.map((game, index) => ({ ...game, score: { side1: 6, side2: index + 2, version: 1 } })),
      })),
    },
  },
  play: async ({ canvas }) => {
    const first = within(canvas.getByRole("list", { name: "Round 1 · 19:00" })).getAllByRole("listitem");
    await expect(first[1]).toHaveTextContent("Astro 4 · singlesElla Grant 6–3 Chris Lee");
  },
};

/** No score in yet: nothing to show, so nothing is. */
export const NoScoresYet: Story = {
  args: { draw: CLUB_NIGHT_DRAW },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector("section")).toBeNull();
  },
};
