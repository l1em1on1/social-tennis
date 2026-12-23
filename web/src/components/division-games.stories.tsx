import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import { DivisionGames } from "./division-games";
import { Card } from "./ui/card";

const unplayed = { score: null, notPlayed: false, withdrawn: false, result: null, ours: false };

const meta = {
  title: "Ladder/DivisionGames",
  component: DivisionGames,
  args: {
    division: 1,
    games: [
      {
        ...unplayed,
        id: "g1",
        sides: ["Alex Hart", "Dev Shah"],
        ours: true,
        score: {
          winner: 1,
          retired: false,
          sets: [{ first: 6, second: 4, firstTiebreak: null, secondTiebreak: null, matchTiebreak: false }],
        },
        result: "6–4",
      },
      { ...unplayed, id: "g2", sides: ["Alex Hart", "Bea Moss"], ours: true, date: "2026-11-21", startTime: "19:00:00", court: "Court 2" },
      { ...unplayed, id: "g3", sides: ["Dev Shah", "Bea Moss"] },
      { ...unplayed, id: "g5", sides: ["Dev Shah", "Cara Diaz"], date: "2026-11-22" },
      { ...unplayed, id: "g6", sides: ["Alex Hart", "Cara Diaz"], ours: true },
      { ...unplayed, id: "g7", sides: ["Alex Hart", "Tom Hill"], ours: true, withdrawn: true, date: "2026-11-23" },
      { ...unplayed, id: "g4", sides: ["Maximiliana Featherstonehaugh", "Bartholomew Cholmondeley"], notPlayed: true },
    ],
  },
  render: (args) => (
    <Card title="Division 1">
      <DivisionGames {...args} />
    </Card>
  ),
} satisfies Meta<typeof DivisionGames>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Each row opens its Game. Only the reader's own ask for a score; others' say when they're agreed for, or "Not played yet". */
export const EachState: Story = {
  play: async ({ canvas }) => {
    const rows = within(canvas.getByRole("list", { name: "Division 1 Games" })).getAllByRole("listitem");
    await expect(rows).toHaveLength(7);
    await expect(within(rows[0]).getByRole("link", { name: "Alex Hart v Dev Shah" })).toHaveAttribute("href", "/games/g1");
    await expect(rows[0]).toHaveTextContent(/^Alex Hart v Dev Shah6–4$/);
    await expect(rows[1]).toHaveTextContent("Score neededAgreed for Sat 21 Nov, 19:00 · Court 2");
    await expect(rows[2]).toHaveTextContent(/^Dev Shah v Bea MossNot played yet$/);
    await expect(rows[3]).toHaveTextContent(/^Dev Shah v Cara DiazAgreed for Sun 22 Nov$/);
    await expect(rows[4]).toHaveTextContent(/^Alex Hart v Cara DiazScore needed$/);
    // Someone left: it won't be played, whatever was agreed.
    await expect(rows[5]).toHaveTextContent(/^Alex Hart v Tom HillWithdrawn$/);
    await expect(rows[6]).toHaveTextContent("Void");
  },
};
