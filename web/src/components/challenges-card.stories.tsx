import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import { challengeWords as words } from "@/words/challenges";
import { gameStatusWords } from "@/words/game";
import { gameListWords } from "@/words/game-lists";
import { ACCEPTED, ALEX, ASKED, CHALLENGE_ID, QUERIED, SCORED, TO_CONFIRM, TO_SCORE, WAITING } from "./challenge-story-data";
import { ChallengesCard } from "./challenges-card";

const meta = {
  title: "Challenges/ChallengesCard",
  component: ChallengesCard,
  args: {
    playerId: ALEX.playerId,
    challenges: [
      ASKED,
      { ...WAITING, id: "00000000-0000-4000-8000-0000000000e1" },
      { ...ACCEPTED, id: "00000000-0000-4000-8000-0000000000e2" },
    ],
  },
} satisfies Meta<typeof ChallengesCard>;
export default meta;
type Story = StoryObj<typeof meta>;

export const ToAnswer: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  play: async ({ canvas }) => {
    const rows = within(canvas.getByRole("list", { name: words.card.label })).getAllByRole("listitem");
    await expect(rows.map((row) => row.textContent)).toEqual([
      `v Jo Bennett${words.state.yours}Wed 25 Nov, 18:30 · 6 - astroRiverside Tennis Club · ${words.kind.Friendly}`,
      `v Jo Bennett${words.state.Waiting}Wed 25 NovRiverside Tennis Club · ${words.kind.Private}`,
      `v Jo Bennett${words.state.On}Wed 25 NovRiverside Tennis Club · ${words.kind.Private}`,
    ]);
    await expect(within(rows[0]).getByRole("link")).toHaveAttribute("href", `/challenges/${CHALLENGE_ID}`);
  },
};

export const Scores: Story = {
  args: {
    challenges: [TO_CONFIRM, QUERIED, TO_SCORE, SCORED].map((challenge, index) => ({
      ...challenge,
      id: `00000000-0000-4000-8000-0000000000f${index}`,
    })),
  },
  play: async ({ canvas }) => {
    const rows = within(canvas.getByRole("list", { name: words.card.label })).getAllByRole("listitem");
    for (const [index, badge] of [
      gameStatusWords.confirm,
      gameStatusWords.queried,
      gameStatusWords.pending,
      words.state.Waiting,
    ].entries()) {
      await expect(within(rows[index]).getByText(badge)).toBeVisible();
    }
  },
};

/** A parent and child with one name. */
export const SameName: Story = {
  args: {
    challenges: [
      {
        ...ACCEPTED,
        players: [...ACCEPTED.players, { ...ACCEPTED.players[0], playerId: "00000000-0000-4000-8000-0000000000e3" }],
      },
    ],
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(gameListWords.withPartners([ALEX.name]), { exact: false })).toBeVisible();
  },
};

export const None: Story = {
  args: { challenges: [] },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(words.card.none)).toBeVisible();
    await expect(canvas.getByRole("link", { name: words.challenge })).toHaveAttribute("href", "/challenges/new");
  },
};
