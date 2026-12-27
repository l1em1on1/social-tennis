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

export const EveryScore: Story = {
  play: async ({ canvas }) => {
    const scores = within(canvas.getByRole("region", { name: "Scores" }));
    await expect(scores.getAllByRole("heading", { level: 4 })).toHaveLength(6);
    const second = within(scores.getByRole("list", { name: "Round 2's courts" }));
    await expect(second.getByText("3–6")).toBeVisible();
    await expect(second.getByRole("img", { name: "won" }).parentElement).toHaveTextContent(/Nia Brooks.*Sam Morgan/);
    await expect(scores.queryAllByRole("button")).toEqual([]);
  },
};

export const SomeStillToCome: Story = {
  args: { date: "2026-11-20", draw: RIVER_SCORED_DRAW },
  play: async ({ canvas }) => {
    const second = within(canvas.getByRole("list", { name: "Round 2's courts" }));
    await expect(second.getByText("v")).toBeVisible();
    await expect(second.queryByRole("img", { name: "won" })).toBeNull();
  },
};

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
    const first = within(canvas.getByRole("list", { name: "Round 1's courts" }));
    const singles = first.getAllByRole("listitem")[1];
    await expect(singles).toHaveTextContent(/Court 4 · singles.*Ella Grant.*6–3.*Chris Lee/);
    await expect(within(singles).getByRole("img", { name: "won" }).parentElement).toHaveTextContent("Ella Grant");
  },
};

export const NoScoresYet: Story = {
  args: { draw: CLUB_NIGHT_DRAW },
  play: async ({ canvas }) => {
    const draw = within(canvas.getByRole("region", { name: "Full draw" }));
    await expect(draw.getAllByRole("listitem")).toHaveLength(4);
    await expect(draw.getByRole("heading", { name: "Round 1 · 19:00" })).toBeVisible();
    const first = within(draw.getByRole("list", { name: "Round 1's courts" }));
    await expect(first.getByText("Court 3")).toBeVisible();
    await expect(first.getByRole("listitem")).toHaveTextContent(
      /Pat Visitor.*Guest.*and.*Alex Morgan.*against.*Jo Bennett.*and.*Nia Brooks/,
    );
    await expect(draw.queryByText("no score yet")).toBeNull();
  },
};
