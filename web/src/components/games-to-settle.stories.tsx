import { leagueManagerWords } from "@/words/league-management";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
import { GamesToSettle } from "./games-to-settle";
import { Card } from "./ui/card";

const meta = {
  title: "Manage/GamesToSettle",
  component: GamesToSettle,
  args: {
    games: [
      { id: "a1", division: 1, sides: ["Nia Brooks", "Ella Grant"] },
      { id: "a2", division: 2, sides: ["Maximiliana Featherstonehaugh", "Ben Whitfield"] },
    ],
  },
  render: (args) => (
    <Card title={leagueManagerWords.beforeClose}>
      <GamesToSettle {...args} />
    </Card>
  ),
} satisfies Meta<typeof GamesToSettle>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Rows: Story = {
  play: async ({ canvas }) => {
    const row = canvas.getByRole("link", { name: "Division 1 Nia Brooks v Ella Grant Settle" });
    await expect(row.closest("li")!.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    // Both sides' names start on one edge, clear of the Division's ring.
    const [first, second] = [canvas.getByText("Nia Brooks"), canvas.getByText("Ella Grant")].map((side) => side.getBoundingClientRect());
    await expect(second.left).toBe(first.left);
    await expect(second.top).toBeGreaterThanOrEqual(first.bottom);
    await expect(first.left).toBeGreaterThan(canvas.getByTitle("Division 1").getBoundingClientRect().right);
  },
};
