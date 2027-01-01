import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
import { allModes } from "../../.storybook/modes";
import { socialStatsWords } from "@/words/social-week-stats";
import { SocialStats } from "./social-stats";

const meta = {
  title: "Stats/SocialStats",
  component: SocialStats,
  args: {
    data: {
      name: "Thursday Club Night",
      weeks: 9,
      results: 64,
      players: [
        { name: "Alex Morgan", yours: true, guestDate: null, weeks: 9, wins: 18, draws: 1, losses: 4, gamesFor: 131, gamesAgainst: 88 },
        {
          name: "Elizabeth Featherstonehaugh-Grant",
          yours: false,
          guestDate: null,
          weeks: 7,
          wins: 11,
          draws: 2,
          losses: 9,
          gamesFor: 104,
          gamesAgainst: 101,
        },
        {
          name: "Pat Visitor",
          yours: false,
          guestDate: "2026-11-19",
          weeks: 1,
          wins: 1,
          draws: 0,
          losses: 2,
          gamesFor: 11,
          gamesAgainst: 16,
        },
      ],
    },
  },
} satisfies Meta<typeof SocialStats>;
export default meta;
type Story = StoryObj<typeof meta>;

export const WithAGuest: Story = {
  parameters: { chromatic: { disableSnapshot: false, modes: { wide: allModes.wide } } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("table", { name: socialStatsWords.title }).clientWidth).toBeLessThan(740);
  },
};
