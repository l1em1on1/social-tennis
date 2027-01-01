import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import { weekStatsWords as words } from "@/words/social-week-stats";
import { SocialWeekStats } from "./social-week-stats";
import { CLUB_NIGHT_DRAW, KEPT_ROUND_DRAW, PLAYERS, RIVER_PLAYED_DRAW, drawOf, named } from "./social-story-data";

const meta = {
  title: "Socials/SocialWeekStats",
  component: SocialWeekStats,
  args: { draw: RIVER_PLAYED_DRAW, yours: new Set([PLAYERS.alex.id]) },
  decorators: [
    (Story) => (
      <div className="rounded-md bg-surface p-4 shadow-card">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof SocialWeekStats>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Played: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  play: async ({ canvas }) => {
    const table = within(canvas.getByRole("table", { name: words.title }));
    const own = table.getByRole("row", { name: /Alex Morgan/ });
    await expect(own).toHaveClass("text-ball");
    await expect(
      within(own)
        .getAllByRole("cell")
        .map((cell) => cell.textContent),
    ).toEqual(["6", "4–0–2", "32–25", "+7"]);
  },
};

export const GuestReplaced: Story = {
  args: { draw: KEPT_ROUND_DRAW },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("rowheader", { name: /Pat Visitor/ })).toHaveTextContent(words.guest);
    await expect(canvas.queryByText("Ella Grant")).toBeNull();
    await expect(canvas.getByText(/Pat Visitor and Alex Morgan|Alex Morgan and Pat Visitor/)).toBeVisible();
  },
};

export const LevelSingles: Story = {
  args: {
    draw: drawOf(
      [named(1, PLAYERS.alex), named(2, { guest: "Alexandra Campbell-Harrison" })],
      [[{ court: 1, singles: true, side1: [1], side2: [2], score: [4, 4] }]],
    ),
  },
  play: async ({ canvas }) => {
    await expect(canvas.getAllByText("0–1–0")).toHaveLength(2);
    await expect(canvas.queryByText(words.mostGames, { exact: false })).toBeNull();
  },
};

export const BeforeScoring: Story = {
  args: { draw: CLUB_NIGHT_DRAW },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("table")).toBeNull();
  },
};
