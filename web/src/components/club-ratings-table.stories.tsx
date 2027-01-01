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
  rating: 1714,
  results: 10,
  lastRatedOn: "2026-06-01",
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
      { ...player, playerId: "nine", name: "Bartholomew Featherstonehaugh", unclaimed: true, rating: 1690, results: 9 },
      { ...player, playerId: "none", name: PLAYERS.sam.name, level: 3, rating: 1500, results: 0, lastRatedOn: null },
    ],
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("cell", { name: "1,714" })).toBeVisible();
    await expect(canvas.getByRole("cell", { name: `1,690 ${words.provisional}` })).toBeVisible();
    await expect(canvas.getByRole("cell", { name: `1,500 ${words.provisional}` })).toBeVisible();
    const table = canvas.getByRole("table", { name: words.title });
    await expect(table.scrollWidth).toBeLessThanOrEqual(table.parentElement!.clientWidth);
  },
};

export const NotCountedYet: Story = {
  args: {
    players: [
      { ...player, results: null, lastRatedOn: null },
      { ...player, playerId: "unrated", name: PLAYERS.sam.name, rating: null, results: null, lastRatedOn: null },
    ],
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(words.unknown)).toBeVisible();
    await expect(canvas.getByText(words.pending)).toBeVisible();
    await expect(canvas.queryByText(words.provisional)).toBeNull();
  },
};
