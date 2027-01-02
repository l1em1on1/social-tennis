import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked, screen, waitFor, within } from "storybook/test";
import { apiCall, scriptApi } from "@/lib/api/__mocks__/scripted";
import { withNotice } from "@/lib/writes/core";
import { challengeWords as words } from "@/words/challenges";
import { resultWords } from "@/words/game";
import { ChallengeDetails } from "./challenge-details";
import { ACCEPTED, ALEX, ASKED, CHALLENGE_ID, FAMILY_ASKED, JO, SCORED, WAITING } from "./challenge-story-data";

const meta = {
  title: "Challenges/ChallengeDetails",
  component: ChallengeDetails,
  args: { challenge: ASKED, playerId: ALEX.playerId, lastDay: "2026-12-20" },
  decorators: [
    (Story) => (
      <div className="flex flex-col gap-4">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ChallengeDetails>;
export default meta;
type Story = StoryObj<typeof meta>;

const PATH = { challengeId: CHALLENGE_ID, playerId: ALEX.playerId };
const landed = (code: string): Promise<void> =>
  waitFor(() => expect(mocked(redirect)).toHaveBeenCalledWith(withNotice(`/challenges/${CHALLENGE_ID}`, "challenge", code)));
const sent = (path: string): unknown => mocked(apiCall).mock.calls.find((call) => call[1] === path)?.[2];

export const Asked: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  beforeEach: () => scriptApi({ "PUT /challenges/{challengeId}/players/{playerId}/accepted": { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByText(words.waitingFor("Alex Morgan"))).toBeVisible();
    await expect(canvas.getByText(words.form.kindHint.Friendly, { exact: false })).toBeVisible();
    await expect(canvas.queryByRole("button", { name: words.cancel.open })).toBeNull();
    await userEvent.click(canvas.getByRole("button", { name: words.answer.yes.one }));
    await landed("accepted");
    await expect(sent("/challenges/{challengeId}/players/{playerId}/accepted")).toMatchObject({ params: { path: PATH } });
  },
};

export const SayingNo: Story = {
  beforeEach: () =>
    scriptApi({
      "PUT /challenges/{challengeId}/players/{playerId}/declined": { status: 409, body: { type: "challenge-over" } },
    }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: words.answer.no }));
    const sheet = within(await screen.findByRole("dialog", { name: words.answer.noTitle }));
    await userEvent.click(sheet.getByRole("button", { name: words.answer.noConfirm }));
    await landed("challenge-over");
  },
};

/** One answer for both of the login's Players. */
export const AFamilyAsked: Story = {
  args: { challenge: FAMILY_ASKED },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(words.answer.both("Alex Morgan and Sam Morgan"))).toBeVisible();
    await expect(canvas.getByRole("button", { name: words.answer.yes.both })).toBeVisible();
    await expect(canvas.getByText(`${words.scoring}: ${words.gamesWon}`)).toBeVisible();
  },
};

export const Waiting: Story = {
  args: { challenge: WAITING },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(words.waitingFor("Jo Bennett"))).toBeVisible();
    await expect(canvas.queryByRole("button", { name: words.answer.yes.one })).toBeNull();
    await expect(canvas.getByRole("button", { name: words.cancel.open })).toBeVisible();
  },
};

export const On: Story = {
  args: { challenge: ACCEPTED },
  parameters: { chromatic: { disableSnapshot: false } },
  beforeEach: () =>
    scriptApi({
      "PUT /challenges/{challengeId}/players/{playerId}/date": {
        status: 400,
        body: { errors: { date: ["Gone"] }, codes: { date: [{ code: "date-gone" }] } },
      },
    }),
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByText(words.on)).toBeVisible();
    await userEvent.type(canvas.getByLabelText(words.when.court.label), "2");
    await userEvent.click(canvas.getByRole("button", { name: words.when.save }));
    await expect(await canvas.findByRole("alert")).toBeVisible();
    await expect(canvas.getByLabelText(words.when.date)).toBeInvalid();
    await expect(canvas.getByLabelText(words.when.court.label)).toHaveValue("2");
    await expect(sent("/challenges/{challengeId}/players/{playerId}/date")).toMatchObject({
      params: { path: PATH },
      body: { date: "2026-11-25", startTime: null, court: "2" },
    });
  },
};

export const CallingItOff: Story = {
  args: { challenge: ACCEPTED },
  beforeEach: () => scriptApi({ "PUT /challenges/{challengeId}/players/{playerId}/cancelled": { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: words.cancel.open }));
    const sheet = within(await screen.findByRole("dialog", { name: words.cancel.title }));
    await userEvent.click(sheet.getByRole("button", { name: words.cancel.confirm }));
    await landed("cancelled");
  },
};

/** Its day has passed: nothing to change any more, only its score to put in. */
export const Played: Story = {
  args: { challenge: { ...ACCEPTED, today: "2026-11-26" } },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("button")).toBeNull();
    await expect(canvas.queryByText(words.on)).toBeNull();
    await expect(canvas.getByRole("link", { name: resultWords.none.enter })).toBeVisible();
  },
};

/** On its day, a scored one can't be moved or called off. */
export const Scored: Story = {
  args: { challenge: SCORED },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("region", { name: resultWords.score.title })).toBeVisible();
    await expect(canvas.queryByRole("button")).toBeNull();
  },
};

export const Declined: Story = {
  args: { challenge: { ...ASKED, state: "Declined", endedById: JO.playerId } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(words.ended.Declined("Jo Bennett"))).toBeVisible();
    await expect(canvas.queryByRole("button")).toBeNull();
  },
};

export const SomeoneLeft: Story = {
  args: { challenge: { ...ACCEPTED, state: "Cancelled" } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(words.ended.Cancelled(null))).toBeVisible();
  },
};
