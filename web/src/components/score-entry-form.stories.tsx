import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import { entryOf } from "@/lib/score";
import type { SetEntry } from "@/lib/score";
import { ScoreEntryForm } from "./score-entry-form";
import { scoreFormWords } from "@/words/score-entry";
import { stepperWords } from "@/words/controls";

const oneSetOf6 = { gamesPerSet: 6, setsPerGame: 1, matchTiebreakDecider: false };
const oneSetOf9 = { gamesPerSet: 9, setsPerGame: 1, matchTiebreakDecider: false };
const bestOf3 = { gamesPerSet: 6, setsPerGame: 3, matchTiebreakDecider: false };
const bestOf3MatchTiebreak = { gamesPerSet: 6, setsPerGame: 3, matchTiebreakDecider: true };

const set = (first: number, second: number, firstPoints = 0, secondPoints = 0): SetEntry => ({ first, second, firstPoints, secondPoints });

const meta = {
  title: "Forms/ScoreEntryForm",
  component: ScoreEntryForm,
  args: {
    gameId: "00000000-0000-4000-8000-000000000009",
    playerId: "00000000-0000-4000-8000-000000000001",
    sides: ["Ben Carter", "Dev Shah"],
    format: oneSetOf6,
    stageStart: "2026-11-01",
    today: "2026-11-22",
  },
} satisfies Meta<typeof ScoreEntryForm>;
export default meta;
type Story = StoryObj<typeof meta>;

type Canvas = Parameters<NonNullable<Story["play"]>>[0]["canvas"];

const verdict = (canvas: Canvas): HTMLElement => canvas.getByRole("status");
const save = (canvas: Canvas): HTMLElement => canvas.getByRole("button", { name: scoreFormWords.save.enter });
const stoppedEarly = (canvas: Canvas): HTMLElement =>
  canvas.getByRole("switch", { name: (name) => name.startsWith(scoreFormWords.retirement.switch) });
const games = (side: string, set: string = scoreFormWords.set.only): string => scoreFormWords.set.games({ set, side });
const points = (side: string): string => scoreFormWords.tiebreak.points({ set: scoreFormWords.set.only, side });
const more = (canvas: Canvas, group: string): HTMLElement =>
  within(canvas.getByRole("group", { name: group })).getByRole("button", { name: stepperWords.more });

export const Empty: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByLabelText(scoreFormWords.playedOn.label)).toHaveValue("2026-11-22");
    await expect(verdict(canvas)).toHaveTextContent("A set ends at 6 games, or 6–5 on a tiebreak.");
    await expect(save(canvas)).toBeDisabled();
  },
};

export const OneSet: Story = {
  args: { initial: { sets: [set(5, 4)] } },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(more(canvas, games("Ben Carter")));
    await expect(canvas.getByRole("region", { name: scoreFormWords.set.only })).toHaveTextContent("6–4");
    await expect(verdict(canvas)).toHaveTextContent(scoreFormWords.verdict.wins("Ben Carter"));
    await expect(save(canvas)).toBeEnabled();
  },
};

export const TiebreakAtFiveAll: Story = {
  args: { initial: { sets: [set(5, 5, 7, 6)] } },
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByText(scoreFormWords.tiebreak.title)).toBeVisible();
    await expect(verdict(canvas)).toHaveTextContent("A tiebreak needs a 2-point lead, like 7–5 or 8–6.");
    await userEvent.click(more(canvas, points("Ben Carter")));
    await expect(canvas.getByLabelText(scoreFormWords.soFar)).toHaveTextContent("6–5(6)");
    await expect(verdict(canvas)).toHaveTextContent(scoreFormWords.verdict.wins("Ben Carter"));
  },
};

export const SetOfNine: Story = {
  args: { format: oneSetOf9, initial: { sets: [set(8, 8, 3, 7)] } },
  play: async ({ canvas }) => {
    await expect(canvas.getByLabelText(scoreFormWords.soFar)).toHaveTextContent("8–9(3)");
    await expect(verdict(canvas)).toHaveTextContent(scoreFormWords.verdict.wins("Dev Shah"));
  },
};

export const BestOfThreeStraightSets: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  args: { format: bestOf3, initial: { sets: [set(6, 4), set(6, 3)] } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("region", { name: scoreFormWords.set.numbered(3) })).toHaveTextContent(scoreFormWords.set.decidingToCome);
    await expect(verdict(canvas)).toHaveTextContent(scoreFormWords.verdict.wins("Ben Carter"));
  },
};

export const MatchTiebreak: Story = {
  args: { format: bestOf3MatchTiebreak, initial: { sets: [set(6, 4), set(3, 6), set(9, 7)] } },
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByRole("region", { name: scoreFormWords.set.matchTiebreak })).toBeVisible();
    await expect(verdict(canvas)).toHaveTextContent("A match tiebreak is first to 10 points.");
    await userEvent.click(more(canvas, games("Ben Carter", scoreFormWords.set.matchTiebreak)));
    await expect(canvas.getByLabelText(scoreFormWords.soFar)).toHaveTextContent("6–4 3–6 [10–7]");
    await expect(save(canvas)).toBeEnabled();
  },
};

export const Retirement: Story = {
  args: { format: bestOf3, initial: { sets: [set(6, 4), set(2, 1)] } },
  play: async ({ canvas, userEvent }) => {
    await expect(verdict(canvas)).toHaveTextContent("A set ends at 6 games, or 6–5 on a tiebreak.");
    await userEvent.click(stoppedEarly(canvas));
    await expect(verdict(canvas)).toHaveTextContent(scoreFormWords.verdict.needsWinner);
    await expect(save(canvas)).toBeDisabled();
    await userEvent.click(canvas.getByRole("radio", { name: "Dev Shah" }));
    await expect(verdict(canvas)).toHaveTextContent(scoreFormWords.verdict.winsByRetirement("Dev Shah"));
    await expect(save(canvas)).toBeEnabled();
  },
};

export const TiebreakEnteredAsSixFive: Story = {
  args: { initial: { sets: [set(6, 4)] } },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(more(canvas, games("Dev Shah")));
    await expect(
      within(canvas.getByRole("region", { name: scoreFormWords.set.only })).getByText(/won on a tiebreak at 5–5: enter its points/),
    ).toBeVisible();
    for (let point = 0; point < 7; point++) await userEvent.click(more(canvas, points("Ben Carter")));
    for (let point = 0; point < 4; point++) await userEvent.click(more(canvas, points("Dev Shah")));
    await expect(canvas.getByLabelText(scoreFormWords.soFar)).toHaveTextContent("6–5(4)");
    await expect(verdict(canvas)).toHaveTextContent(scoreFormWords.verdict.wins("Ben Carter"));
    await expect(save(canvas)).toBeEnabled();
  },
};

export const Impossible: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  args: { initial: { sets: [set(6, 6)] } },
  play: async ({ canvas }) => {
    await expect(
      within(canvas.getByRole("region", { name: scoreFormWords.set.only })).getByText(
        "6–6 can't happen: at 5–5 the set goes to a tiebreak.",
      ),
    ).toBeVisible();
    await expect(more(canvas, games("Ben Carter"))).toBeDisabled();
    await expect(save(canvas)).toBeDisabled();
  },
};

export const Correcting: Story = {
  args: {
    mode: "correct",
    version: 7,
    format: bestOf3MatchTiebreak,
    initial: {
      sets: [entryOf({ first: 6, second: 5, firstTiebreak: 7, secondTiebreak: 4 }), set(3, 6), set(10, 7)],
      playedOn: "2026-11-12",
    },
  },
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByLabelText(scoreFormWords.soFar)).toHaveTextContent("6–5(4) 3–6 [10–7]");
    await expect(canvas.getByLabelText(scoreFormWords.playedOn.label)).toHaveValue("2026-11-12");
    await expect(verdict(canvas)).toHaveTextContent(scoreFormWords.verdict.unchanged.correct);
    await expect(canvas.getByRole("button", { name: scoreFormWords.save.correct })).toBeDisabled();
    await userEvent.click(more(canvas, games("Ben Carter", scoreFormWords.set.matchTiebreak)));
    await expect(canvas.getByLabelText(scoreFormWords.soFar)).toHaveTextContent("6–5(4) 3–6 [11–7]");
    await expect(verdict(canvas)).toHaveTextContent("Past 10, a match tiebreak ends as soon as someone is 2 points clear.");
    await userEvent.click(more(canvas, games("Dev Shah", scoreFormWords.set.matchTiebreak)));
    await userEvent.click(more(canvas, games("Dev Shah", scoreFormWords.set.matchTiebreak)));
    await expect(verdict(canvas)).toHaveTextContent(scoreFormWords.verdict.wins("Ben Carter"));
    await expect(canvas.getByRole("button", { name: scoreFormWords.save.correct })).toBeEnabled();
  },
};

export const ChangingWhatYouSaid: Story = {
  args: {
    mode: "query",
    version: 5,
    initial: { sets: [set(4, 6)], playedOn: "2026-11-20", note: "I got the last two games" },
    changing: { sets: [set(6, 3)], playedOn: "2026-11-20" },
  },
  play: async ({ canvas, userEvent }) => {
    const send = canvas.getByRole("button", { name: scoreFormWords.save.query });
    await expect(canvas.getByLabelText(scoreFormWords.note)).toHaveValue("I got the last two games");
    await expect(canvas.getByLabelText(scoreFormWords.soFar)).toHaveTextContent("4–6");
    await expect(send).toBeEnabled();
    const fewer = (group: string): HTMLElement =>
      within(canvas.getByRole("group", { name: group })).getByRole("button", { name: stepperWords.less });
    for (const name of [games("Dev Shah"), games("Dev Shah"), games("Dev Shah")]) await userEvent.click(fewer(name));
    for (const name of [games("Ben Carter"), games("Ben Carter")]) await userEvent.click(more(canvas, name));
    await expect(verdict(canvas)).toHaveTextContent(scoreFormWords.verdict.unchanged.query);
    await expect(send).toBeDisabled();
  },
};

export const Overriding: Story = {
  args: {
    mode: "override",
    playerId: undefined,
    version: 7,
    format: bestOf3,
    initial: { sets: [set(6, 4), set(2, 1)], retirementWinner: 2 },
  },
  play: async ({ canvas, userEvent }) => {
    await expect(stoppedEarly(canvas)).toBeChecked();
    await expect(canvas.getByRole("radio", { name: "Dev Shah" })).toBeChecked();
    await expect(canvas.getByRole("button", { name: scoreFormWords.save.override })).toBeDisabled();
    await userEvent.click(canvas.getByRole("radio", { name: "Ben Carter" }));
    await expect(verdict(canvas)).toHaveTextContent(scoreFormWords.verdict.winsByRetirement("Ben Carter"));
    await expect(canvas.getByRole("button", { name: scoreFormWords.save.override })).toBeEnabled();
  },
};
