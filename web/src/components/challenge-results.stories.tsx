import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import { challengeWords } from "@/words/challenges";
import { ChallengeResults } from "./challenge-results";
import { ALEX, JO, LEVEL, WON } from "./challenge-story-data";

const words = challengeWords.results;

const meta = {
  title: "Challenges/ChallengeResults",
  component: ChallengeResults,
  args: { challenges: [WON, { ...LEVEL, id: "00000000-0000-4000-8000-0000000000e4" }], playerId: ALEX.playerId },
} satisfies Meta<typeof ChallengeResults>;
export default meta;
type Story = StoryObj<typeof meta>;
type Play = Parameters<NonNullable<Story["play"]>>[0];

const rows = ({ canvas }: Play): (string | null)[] =>
  within(canvas.getByRole("list", { name: words.title }))
    .getAllByRole("listitem")
    .map((row) => row.textContent);

export const Played: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  play: async (context) => {
    await expect(rows(context)).toEqual([
      expect.stringMatching(/^v Jo BennettWon6–4 3–6 \[10–7\] · Wed 25 Nov/),
      expect.stringMatching(/^v Jo BennettLevel8–8 · Wed 25 Nov/),
    ]);
  },
};

export const FromTheOtherSide: Story = {
  args: { playerId: JO.playerId },
  play: async (context) => {
    await expect(rows(context)[0]).toMatch(/^v Alex MorganLost4–6 6–3 \[7–10\]/);
  },
};

export const None: Story = {
  args: { challenges: [] },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(words.none)).toBeVisible();
  },
};
