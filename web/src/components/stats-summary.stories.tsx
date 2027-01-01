import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import { allModes } from "../../.storybook/modes";
import { weekStatsWords as words } from "@/words/social-week-stats";
import { StatsSummary } from "./stats-summary";

const meta = {
  title: "Stats/StatsSummary",
  component: StatsSummary,
  args: {
    data: {
      name: "Riverside Tennis Club",
      results: 42,
      games: 398,
      players: [
        { name: "Alex Morgan", yours: true, wins: 18, draws: 1, losses: 4, gamesFor: 131, gamesAgainst: 88 },
        { name: "Elizabeth Featherstonehaugh-Grant", yours: false, wins: 11, draws: 2, losses: 9, gamesFor: 104, gamesAgainst: 101 },
        { name: "Cat Ng", yours: false, wins: 3, draws: 0, losses: 12, gamesFor: 51, gamesAgainst: 97 },
      ],
    },
  },
} satisfies Meta<typeof StatsSummary>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Club: Story = {
  parameters: { chromatic: { disableSnapshot: false, modes: { light: { disable: true }, wide: allModes.wide } } },
};

export const League: Story = { args: { league: true } };

/** A tap on a heading sorts by it, and another turns it round. */
export const Sorted: Story = {
  play: async ({ canvas, userEvent }) => {
    const names = (): (string | undefined)[] => canvas.getAllByRole("rowheader").map((cell) => cell.textContent?.replace(words.yours, ""));
    const [alex, elizabeth, cat] = names();
    const heading = (name: string): HTMLElement => canvas.getByRole("columnheader", { name });
    const tap = (name: string): Promise<void> => userEvent.click(within(heading(name)).getByRole("button"));

    await expect(heading(words.record)).toHaveAttribute("aria-sort", "descending");
    await expect(canvas.getByText(words.order.record.first)).toBeVisible();

    await tap(words.player);
    await expect(names()).toEqual([alex, cat, elizabeth]);
    await expect(heading(words.player)).toHaveAttribute("aria-sort", "ascending");
    await expect(heading(words.record)).not.toHaveAttribute("aria-sort");
    await expect(canvas.getByText(words.order.player.first)).toBeVisible();
    // The arrow is where a thumb goes to turn it round: no other heading's tap area may cover it.
    const arrow = heading(words.player).querySelector("svg")!;
    const { x, y, width, height } = arrow.getBoundingClientRect();
    await expect(heading(words.player)).toContainElement(document.elementFromPoint(x + width / 2, y + height / 2) as HTMLElement | null);
    await userEvent.click(arrow);
    await expect(names()).toEqual([elizabeth, cat, alex]);

    for (const [column, label] of [
      ["played", words.played],
      ["record", words.record],
      ["games", words.gamesLabel],
      ["difference", words.difference],
    ] as const) {
      await tap(label);
      await expect(names()).toEqual([alex, elizabeth, cat]);
      await expect(heading(label)).toHaveAttribute("aria-sort", "descending");
      await userEvent.keyboard("{Enter}");
      await expect(names()).toEqual([cat, elizabeth, alex]);
      await expect(heading(label)).toHaveAttribute("aria-sort", "ascending");
      await expect(canvas.getByText(words.order[column].reversed)).toBeVisible();
    }
  },
};
