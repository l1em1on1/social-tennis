import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import type { components } from "@/lib/api/schema";
import { ScoreHistory } from "./score-history";
import { scoreHistoryWords } from "@/words/game";

const set = (first: number, second: number, matchTiebreak = false): components["schemas"]["SetScore"] => ({
  first,
  second,
  firstTiebreak: null,
  secondTiebreak: null,
  matchTiebreak,
});

const entered = {
  kind: "Entered" as const,
  by: "Dev Shah",
  at: "2026-11-12T21:40:00Z",
  before: null,
  after: { playedOn: "2026-11-12", sets: [set(6, 4), set(3, 6), set(7, 10, true)], winner: 2, retired: false },
};
const corrected = {
  kind: "Corrected" as const,
  by: "Ben Carter",
  at: "2026-11-13T08:12:00Z",
  before: entered.after,
  after: { playedOn: "2026-11-12", sets: [set(6, 4), set(3, 6), set(10, 7, true)], winner: 1, retired: false },
};
const overridden = {
  kind: "Overridden" as const,
  by: "Priya Nair",
  at: "2026-12-02T10:05:00Z",
  before: corrected.after,
  after: { playedOn: "2026-11-11", sets: [set(6, 4), set(2, 1)], winner: 1, retired: true },
};

const meta = {
  title: "Match/ScoreHistory",
  component: ScoreHistory,
  args: { history: [corrected, entered], sides: ["Ben Carter", "Dev Shah"], timeZone: "Europe/London" },
} satisfies Meta<typeof ScoreHistory>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Corrected: Story = {
  play: async ({ canvas }) => {
    const items = within(canvas.getByRole("list", { name: scoreHistoryWords.label })).getAllByRole("listitem");
    await expect(items[0]).toHaveTextContent(`Ben Carter ${scoreHistoryWords.did.Corrected} · 13 Nov, 08:12`);
    await expect(items[0]).toHaveTextContent(
      `6–4 3–6 [7–10] · ${scoreHistoryWords.won("Dev Shah")} → ${scoreHistoryWords.to} 6–4 3–6 [10–7] · ${scoreHistoryWords.won("Ben Carter")}`,
    );
    await expect(items[1]).toHaveTextContent(`Dev Shah ${scoreHistoryWords.did.Entered} · 12 Nov, 21:40`);
  },
};

export const Accepted: Story = {
  args: { history: [{ ...corrected, kind: "Accepted" }, entered] },
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole("listitem")[0]).toHaveTextContent(`Ben Carter ${scoreHistoryWords.did.Accepted}`);
  },
};

export const Overridden: Story = {
  args: { history: [overridden, corrected, entered] },
  play: async ({ canvas }) => {
    const first = within(canvas.getByRole("list", { name: scoreHistoryWords.label })).getAllByRole("listitem")[0];
    await expect(first).toHaveTextContent(`Priya Nair (manager) ${scoreHistoryWords.did.Overridden} · 2 Dec, 10:05`);
    await expect(first).toHaveTextContent(
      `6–4 2–1 · ${scoreHistoryWords.wonByRetirement("Ben Carter")} · ${scoreHistoryWords.playedOn("11 Nov 2026")}`,
    );
  },
};

export const ByAManager: Story = {
  args: { history: [{ ...overridden, by: null }] },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("listitem")).toHaveTextContent(`A manager ${scoreHistoryWords.did.Overridden}`);
  },
};

export const RecordedByAManager: Story = {
  args: {
    history: [
      { ...corrected, before: { ...entered.after } },
      { ...entered, kind: "Recorded" as const, by: "Priya Nair" },
    ],
  },
  play: async ({ canvas }) => {
    const items = within(canvas.getByRole("list", { name: scoreHistoryWords.label })).getAllByRole("listitem");
    await expect(items[1]).toHaveTextContent(`Priya Nair (manager) ${scoreHistoryWords.did.Recorded} · 12 Nov, 21:40`);
    await expect(items[0]).toHaveTextContent(`Ben Carter ${scoreHistoryWords.did.Corrected}`);
  },
};
