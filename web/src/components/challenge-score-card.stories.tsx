import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked, waitFor } from "storybook/test";
import { apiCall, scriptApi } from "@/lib/api/__mocks__/scripted";
import { withNotice } from "@/lib/writes/core";
import { challengeWords } from "@/words/challenges";
import { confirmScoreWords, gameStatusWords, resultWords } from "@/words/game";
import { ChallengeScoreCard } from "./challenge-score-card";
import { ACCEPTED, ALEX, CHALLENGE_ID, JO, LEVEL, QUERIED, SCORED, TO_CONFIRM, TO_SCORE, WON } from "./challenge-story-data";

const words = challengeWords.score;
const CONFIRMED = "/challenges/{challengeId}/players/{playerId}/score/confirmed";

const meta = {
  title: "Challenges/ChallengeScoreCard",
  component: ChallengeScoreCard,
  args: { challenge: TO_SCORE },
} satisfies Meta<typeof ChallengeScoreCard>;
export default meta;
type Story = StoryObj<typeof meta>;

const landed = (code: string): Promise<void> =>
  waitFor(() => expect(mocked(redirect)).toHaveBeenCalledWith(withNotice(`/challenges/${CHALLENGE_ID}`, "challenge", code)));

export const ToScore: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText(gameStatusWords.pending)).toBeVisible();
    await expect(canvas.getByRole("link", { name: resultWords.none.enter })).toHaveAttribute("href", `/challenges/${CHALLENGE_ID}/score`);
  },
};

export const NotYetItsDay: Story = {
  args: { challenge: ACCEPTED },
  play: async ({ canvasElement }) => {
    await expect(canvasElement).toHaveTextContent("");
  },
};

export const ToConfirm: Story = {
  args: { challenge: TO_CONFIRM },
  parameters: { chromatic: { disableSnapshot: false } },
  beforeEach: () => scriptApi({ [`PUT ${CONFIRMED}`]: { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByText(gameStatusWords.confirm)).toBeVisible();
    await expect(canvas.getByText(confirmScoreWords.asked.deadline("28 Nov, 20:15"))).toBeVisible();
    await expect(canvas.getByRole("link", { name: confirmScoreWords.asked.query })).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: confirmScoreWords.asked.confirm }));
    await landed("confirmed");
    await expect(mocked(apiCall)).toHaveBeenCalledWith("PUT", CONFIRMED, {
      params: { path: { challengeId: CHALLENGE_ID, playerId: ALEX.playerId } },
      body: { version: 7 },
    });
  },
};

export const ChangedMeanwhile: Story = {
  args: { challenge: TO_CONFIRM },
  beforeEach: () => scriptApi({ [`PUT ${CONFIRMED}`]: { status: 409, body: { type: "score-changed" } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: confirmScoreWords.asked.confirm }));
    await landed("score-changed");
  },
};

export const WaitingForThem: Story = {
  args: { challenge: SCORED },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(confirmScoreWords.waiting({ side: JO.name, until: "28 Nov, 20:15" }))).toBeVisible();
    await expect(canvas.getByRole("link", { name: resultWords.score.correct })).toBeVisible();
    await expect(canvas.queryByRole("button")).toBeNull();
  },
};

export const Queried: Story = {
  args: { challenge: QUERIED },
  parameters: { chromatic: { disableSnapshot: false } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(confirmScoreWords.queried.title(JO.name))).toBeVisible();
    await expect(canvas.getByText(words.queriedHint)).toBeVisible();
    await expect(canvas.getByRole("button", { name: confirmScoreWords.asked.confirm })).toBeVisible();
  },
};

/** Alex's own answer to Jo's. */
export const QueriedBack: Story = {
  args: { challenge: { ...SCORED, score: { ...SCORED.score!, status: "Queried", answerBy: null } } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(words.waitingQueried(JO.name))).toBeVisible();
  },
};

export const Final: Story = {
  args: { challenge: WON },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("table", { name: resultWords.table.caption })).toHaveTextContent("[10]");
    await expect(canvas.getByText(words.final)).toBeVisible();
    await expect(canvas.queryByRole("link")).toBeNull();
  },
};

export const Level: Story = {
  args: { challenge: LEVEL },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("table", { name: resultWords.table.games })).toBeVisible();
    await expect(canvas.getByText(words.level, { exact: false })).toBeVisible();
    await expect(canvas.queryByLabelText(resultWords.table.won)).toBeNull();
  },
};
