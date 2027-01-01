import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { allModes } from "../../.storybook/modes";
import { StatsSummary } from "./stats-summary";

const meta = {
  title: "Stats/StatsSummary",
  component: StatsSummary,
  args: {
    data: {
      name: "Riverside Tennis Club",
      results: 42,
      games: 398,
      players: [
        { name: "Alex Morgan", yours: true, wins: 18, draws: 1, losses: 4, gamesFor: 131, gamesAgainst: 88 },
        { name: "Elizabeth Featherstonehaugh-Grant", yours: false, wins: 11, draws: 2, losses: 9, gamesFor: 104, gamesAgainst: 101 },
        { name: "Cat Ng", yours: false, wins: 3, draws: 0, losses: 12, gamesFor: 51, gamesAgainst: 97 },
      ],
    },
  },
} satisfies Meta<typeof StatsSummary>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Club: Story = {
  parameters: { chromatic: { disableSnapshot: false, modes: { light: { disable: true }, wide: allModes.wide } } },
};

export const League: Story = { args: { league: true } };
