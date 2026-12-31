import { socialScoreWords } from "@/words/social-scores";
import { socialDrawWords } from "@/words/social-draw";
import { socialWeekWords } from "@/words/social-week";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import { SocialScores } from "./social-scores";
import { CLUB_NIGHT_DRAW, CLUB_NIGHT_COURTS_DRAW, RIVER_PLAYED_DRAW, RIVER_SCORED_DRAW } from "./social-story-data";
import { versusWord } from "@/words/controls";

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
    const scores = within(canvas.getByRole("region", { name: socialWeekWords.scores }));
    await expect(scores.getAllByRole("heading", { level: 4 })).toHaveLength(6);
    const second = within(scores.getByRole("list", { name: socialDrawWords.courts(2) }));
    const score = second.getByText("3–6");
    await expect(score).toBeVisible();
    const winners = second.getByText("won").parentElement!;
    await expect(winners).toHaveTextContent(/Nia Brooks.*Sam Morgan/);
    await expect(second.getByText("Nia Brooks").parentElement).toHaveClass("bg-ball");
    await expect(second.getByText("Alex Morgan").parentElement).not.toHaveClass("bg-ball");
    await expect(score.getBoundingClientRect().top).toBeGreaterThanOrEqual(winners.getBoundingClientRect().bottom);
    await expect(parseFloat(getComputedStyle(score).fontSize)).toBeGreaterThan(
      parseFloat(getComputedStyle(second.getByText("Nia Brooks")).fontSize),
    );
    await expect(scores.queryAllByRole("button")).toEqual([]);
  },
};

export const SomeStillToCome: Story = {
  args: { date: "2026-11-20", draw: RIVER_SCORED_DRAW },
  play: async ({ canvas }) => {
    const second = within(canvas.getByRole("list", { name: socialDrawWords.courts(2) }));
    await expect(second.getByText(versusWord)).toBeVisible();
    await expect(second.queryByText("won")).toBeNull();
  },
};

export const ClubCourts: Story = {
  args: {
    draw: {
      ...CLUB_NIGHT_COURTS_DRAW,
      rounds: CLUB_NIGHT_COURTS_DRAW.rounds.map((round) => ({
        ...round,
        games: round.games.map((game, index) => ({ ...game, score: { side1: 6, side2: index === 0 ? 6 : 3, version: 1 } })),
      })),
    },
  },
  play: async ({ canvas }) => {
    const first = within(canvas.getByRole("list", { name: socialDrawWords.courts(1) }));
    const [doubles, singles] = first.getAllByRole("listitem");
    await expect(within(doubles).getByText("6–6")).toBeVisible();
    await expect(within(doubles).queryByText("won")).toBeNull();
    await expect(singles).toHaveTextContent(/Court 4 · singles.*Ella Grant.*Chris Lee.*6–3/);
    await expect(within(singles).getByText("won").parentElement).toHaveTextContent("Ella Grant");
  },
};

export const NoScoresYet: Story = {
  args: { draw: CLUB_NIGHT_DRAW },
  play: async ({ canvas }) => {
    const draw = within(canvas.getByRole("region", { name: socialScoreWords.fullDraw }));
    await expect(draw.getAllByRole("listitem")).toHaveLength(4);
    await expect(draw.getByRole("heading", { name: "Round 1 · 19:00" })).toBeVisible();
    const first = within(draw.getByRole("list", { name: socialDrawWords.courts(1) }));
    await expect(first.getByText("Court 3")).toBeVisible();
    await expect(first.getByRole("listitem")).toHaveTextContent(
      /Pat Visitor.*Guest.*and.*Alex Morgan.*against.*Jo Bennett.*and.*Nia Brooks/,
    );
    await expect(draw.queryByText("no score yet")).toBeNull();
  },
};
