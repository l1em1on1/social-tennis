import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked, waitFor, within } from "storybook/test";
import { apiCall, scriptApi } from "@/lib/api/__mocks__/scripted";
import { withNotice } from "@/lib/writes/core";
import { challengeWords } from "@/words/challenges";
import { stepperWords } from "@/words/controls";
import { describeFieldError } from "@/words/field-errors";
import { scoreFormWords } from "@/words/score-entry";
import { ChallengeScoreForm } from "./challenge-score-form";
import { ALEX, CHALLENGE_ID, GAMES_TO_SCORE, JO, SCORED, TO_CONFIRM, TO_SCORE } from "./challenge-story-data";

const words = challengeWords.score;
const SCORE = "/challenges/{challengeId}/players/{playerId}/score";

const meta = {
  title: "Challenges/ChallengeScoreForm",
  component: ChallengeScoreForm,
  args: { challenge: GAMES_TO_SCORE, playerId: ALEX.playerId, mode: "enter" },
} satisfies Meta<typeof ChallengeScoreForm>;
export default meta;
type Story = StoryObj<typeof meta>;
type Play = Parameters<NonNullable<Story["play"]>>[0];

async function add({ canvas, userEvent }: Play, set: string, side: string, games: number): Promise<void> {
  const more = within(canvas.getByRole("group", { name: scoreFormWords.set.games({ set, side }) })).getByRole("button", {
    name: stepperWords.more,
  });
  for (let game = 0; game < games; game++) await userEvent.click(more);
}
const landed = (code: string): Promise<void> =>
  waitFor(() => expect(mocked(redirect)).toHaveBeenCalledWith(withNotice(`/challenges/${CHALLENGE_ID}`, "challenge", code)));
const set = (first: number, second: number): object => ({ first, second, firstTiebreak: null, secondTiebreak: null });
const sent = (body: object): Promise<void> =>
  expect(mocked(apiCall)).toHaveBeenCalledWith("PUT", SCORE, {
    params: { path: { challengeId: CHALLENGE_ID, playerId: ALEX.playerId } },
    body,
  });

export const GamesWon: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  beforeEach: () => scriptApi({ [`PUT ${SCORE}`]: { status: 204 } }),
  play: async (context) => {
    const { canvas, userEvent } = context;
    const [save, verdict] = [canvas.getByRole("button", { name: scoreFormWords.save.enter }), canvas.getByRole("status")];
    await expect(save).toBeDisabled();
    await expect(verdict).toHaveTextContent(words.gamesToPlay);
    await add(context, words.games, ALEX.name, 2);
    await expect(verdict).toHaveTextContent(scoreFormWords.verdict.wins(ALEX.name));
    await add(context, words.games, JO.name, 2);
    await expect(verdict).toHaveTextContent(words.level);
    await userEvent.click(save);
    await landed("scored");
    await sent({ sets: [set(2, 2)], retirementWinner: null, version: null });
  },
};

export const Sets: Story = {
  args: { challenge: { ...TO_SCORE, scoreFormat: { gamesPerSet: 6, setsPerGame: 1, matchTiebreakDecider: false } } },
  beforeEach: () => scriptApi({ [`PUT ${SCORE}`]: { status: 204 } }),
  play: async (context) => {
    const { canvas, userEvent } = context;
    await add(context, scoreFormWords.set.only, JO.name, 3);
    await expect(canvas.getByRole("button", { name: scoreFormWords.save.enter })).toBeDisabled();
    await userEvent.click(canvas.getByRole("switch", { name: (name) => name.startsWith(scoreFormWords.retirement.switch) }));
    await userEvent.click(canvas.getByRole("radio", { name: ALEX.name }));
    await userEvent.click(canvas.getByRole("button", { name: scoreFormWords.save.enter }));
    await landed("scored");
    await sent({ sets: [set(0, 3)], retirementWinner: 1, version: null });
  },
};

/** It starts from theirs, and has to differ. */
export const ADifferentScore: Story = {
  args: { challenge: TO_CONFIRM, mode: "query" },
  parameters: { chromatic: { disableSnapshot: false } },
  beforeEach: () =>
    scriptApi({
      [`PUT ${SCORE}`]: { status: 400, body: { errors: { sets: ["Same"] }, codes: { sets: [{ code: "same-score" }] } } },
    }),
  play: async (context) => {
    const { canvas, userEvent } = context;
    await expect(canvas.getByRole("button", { name: scoreFormWords.save.query })).toBeDisabled();
    await expect(canvas.getByRole("status")).toHaveTextContent(scoreFormWords.verdict.unchanged.query);
    await add(context, words.games, ALEX.name, 1);
    await userEvent.click(canvas.getByRole("button", { name: scoreFormWords.save.query }));
    await expect(await canvas.findByText(describeFieldError({ code: "same-score" }))).toBeVisible();
    await sent({ sets: [set(10, 12)], retirementWinner: null, version: 7 });
    // What's entered stays.
    await expect(canvas.getByLabelText(scoreFormWords.soFar)).toHaveTextContent("10–12");
  },
};

export const CorrectedTooLate: Story = {
  args: { challenge: SCORED, mode: "correct" },
  beforeEach: () => scriptApi({ [`PUT ${SCORE}`]: { status: 409, body: { type: "game-scored" } } }),
  play: async (context) => {
    const { canvas, userEvent } = context;
    await add(context, words.games, JO.name, 1);
    await userEvent.click(canvas.getByRole("button", { name: scoreFormWords.save.correct }));
    await landed("game-scored");
  },
};
