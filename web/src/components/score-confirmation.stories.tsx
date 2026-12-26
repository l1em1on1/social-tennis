import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
import { ScoreConfirmation } from "./score-confirmation";

const waiting = {
  status: "Waiting" as const,
  askedSide: 2,
  answerBy: "2026-11-25T18:30:00Z",
  answeredBy: null,
  proposed: null,
  note: null,
  turns: [],
  version: 4,
};

const queried = {
  ...waiting,
  status: "Queried" as const,
  answeredBy: "Dev Shah",
  proposed: {
    playedOn: "2026-11-20",
    sets: [{ first: 6, second: 4, firstTiebreak: null, secondTiebreak: null, matchTiebreak: false }],
    winner: 1,
    retired: false,
  },
  note: "I got the last two games",
};

const meta = {
  title: "Match/ScoreConfirmation",
  component: ScoreConfirmation,
  args: {
    gameId: "00000000-0000-4000-8000-000000000009",
    confirmation: waiting,
    turn: null,
    playerId: "00000000-0000-4000-8000-0000000000a1",
    sides: ["Ben Carter", "Dev Shah"],
    timeZone: "Europe/London",
  },
} satisfies Meta<typeof ScoreConfirmation>;
export default meta;
type Story = StoryObj<typeof meta>;

export const YoursToConfirm: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  args: { turn: "Answer" },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("region", { name: "Confirm the score" })).toHaveTextContent(
      "If you don't answer by 25 Nov, 18:30, it stands.",
    );
    await expect(canvas.getByRole("button", { name: "Yes, confirm it" })).toBeVisible();
    await expect(canvas.getByRole("link", { name: "No, I have a different score" })).toHaveAttribute(
      "href",
      "/games/00000000-0000-4000-8000-000000000009/score",
    );
  },
};

export const WaitingForTheOtherSide: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Waiting for Dev Shah to confirm it. With no answer by 25 Nov, 18:30, it stands.")).toBeVisible();
    await expect(canvas.queryByRole("button")).toBeNull();
  },
};

export const QueriedYoursToDecide: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  args: { confirmation: queried, turn: "Decide" },
  play: async ({ canvas }) => {
    const region = canvas.getByRole("region", { name: "Score queried" });
    await expect(region).toHaveTextContent("Dev Shah has a different score");
    await expect(region).toHaveTextContent("6–4 · Ben Carter won · played 20 Nov 2026");
    await expect(region).toHaveTextContent("“I got the last two games”");
    await expect(canvas.getByRole("button", { name: "Accept their score" })).toBeVisible();
  },
};

export const QueriedByYou: Story = {
  args: { confirmation: queried, turn: "Reconsider" },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("button", { name: "Confirm the score above after all" })).toBeVisible();
    await expect(canvas.getByRole("link", { name: "Change what you said" })).toBeVisible();
  },
};

export const QueriedReadByOthers: Story = {
  args: { confirmation: queried },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("region", { name: "Score queried" })).toHaveTextContent("a manager decides");
    await expect(canvas.queryByRole("button")).toBeNull();
  },
};

export const SettledByAManager: Story = {
  args: { confirmation: { ...waiting, status: "Confirmed" } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("✓ Settled by a manager.")).toBeVisible();
  },
};

export const Confirmed: Story = {
  args: { confirmation: { ...waiting, status: "Confirmed", answeredBy: "Dev Shah" } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("✓ Confirmed by Dev Shah.")).toBeVisible();
  },
};
