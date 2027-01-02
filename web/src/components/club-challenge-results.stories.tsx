import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import type { components } from "@/lib/api/schema";
import { challengeWords } from "@/words/challenges";
import { ClubChallengeResults } from "./club-challenge-results";
import { ALEX, JO, NIA, SAM } from "./challenge-story-data";

const words = challengeWords.manage;
const set = (first: number, second: number): components["schemas"]["ScoreSet"] => ({
  first,
  second,
  firstTiebreak: null,
  secondTiebreak: null,
});

const meta = {
  title: "Manage/ClubChallengeResults",
  component: ClubChallengeResults,
  args: {
    results: [
      {
        id: "1",
        kind: "Counts",
        date: "2026-11-20",
        side1: [ALEX.name],
        side2: [JO.name],
        scoreFormat: { gamesPerSet: 6, setsPerGame: 3, matchTiebreakDecider: true },
        sets: [set(6, 4), set(3, 6), set(7, 10)],
        winner: 2,
        retired: false,
      },
      {
        id: "2",
        kind: "Friendly",
        date: "2026-11-18",
        side1: [ALEX.name, SAM.name],
        side2: [JO.name, NIA.name],
        scoreFormat: null,
        sets: [set(8, 8)],
        winner: null,
        retired: false,
      },
    ],
  },
} satisfies Meta<typeof ClubChallengeResults>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Played: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  play: async ({ canvas }) => {
    const [counts, friendly] = within(canvas.getByRole("list", { name: words.results })).getAllByRole("listitem");
    await expect(counts).toHaveTextContent(`6–4 3–6 [7–10] · ${words.won(JO.name)}`);
    await expect(within(counts).getByText(challengeWords.kind.Counts)).toBeVisible();
    await expect(friendly).toHaveTextContent(`8–8 · ${challengeWords.results.level}`);
  },
};

export const None: Story = {
  args: { results: [] },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(words.none)).toBeVisible();
  },
};
