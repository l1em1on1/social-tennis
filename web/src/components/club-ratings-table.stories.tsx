import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
import { clubRatingsWords as words } from "@/words/club-ratings";
import { ClubRatingsTable } from "./club-ratings-table";
import { PLAYERS } from "./social-story-data";

const player = {
  playerId: PLAYERS.alex.id,
  name: PLAYERS.alex.name,
  unclaimed: false,
  level: 4,
  doubles: { rating: 1714, results: 10, lastRatedOn: "2026-06-01" },
  singles: { rating: 1652, results: 1, lastRatedOn: "2026-05-24" },
};

const meta = {
  title: "Manage/ClubRatingsTable",
  component: ClubRatingsTable,
  args: { players: [player] },
} satisfies Meta<typeof ClubRatingsTable>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Provisional: Story = {
  args: {
    players: [
      player,
      {
        ...player,
        playerId: "nine",
        name: "Bartholomew Featherstonehaugh",
        unclaimed: true,
        doubles: { ...player.doubles, rating: 1690, results: 9 },
        singles: { rating: 1680, results: 0, lastRatedOn: null },
      },
    ],
  },
  play: async ({ canvas }) => {
    const [settled, one] = canvas.getAllByRole("cell");
    await expect(settled).toHaveTextContent(`1,714${words.results(10)}${words.latest}1 Jun 2026`);
    await expect(one).toHaveTextContent(`1,652${words.provisional}${words.results(1)}${words.latest}24 May 2026`);
    await expect(canvas.getByText("1,690").parentElement).toHaveTextContent(words.provisional);
    await expect(canvas.getByText("1,680").parentElement).toHaveTextContent(`1,680${words.provisional}${words.results(0)}`);
    const table = canvas.getByRole("table", { name: words.title });
    await expect(table.scrollWidth).toBeLessThanOrEqual(table.parentElement!.clientWidth);
  },
};

export const NotCountedYet: Story = {
  args: {
    players: [
      { ...player, singles: { rating: 1714, results: null, lastRatedOn: null } },
      {
        ...player,
        playerId: "unrated",
        name: PLAYERS.sam.name,
        doubles: { rating: null, results: null, lastRatedOn: null },
        singles: { rating: null, results: null, lastRatedOn: null },
      },
    ],
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(words.unknown)).toBeVisible();
    await expect(canvas.getAllByText(words.pending)).toHaveLength(2);
    await expect(canvas.queryByText(words.provisional)).toBeNull();
  },
};
