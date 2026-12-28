import { gameListWords } from "@/words/game-lists";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import { DivisionGames } from "./division-games";
import { Card } from "./ui/card";
import { arrangeWords, gameStatusWords } from "@/words/game";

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
      {
        ...unplayed,
        id: "g8",
        sides: ["Priya Featherstone", "Dev Shah"],
        score: {
          winner: 1,
          retired: true,
          sets: [
            { first: 6, second: 5, firstTiebreak: null, secondTiebreak: 4, matchTiebreak: false },
            { first: 5, second: 6, firstTiebreak: 3, secondTiebreak: null, matchTiebreak: false },
            { first: 2, second: 1, firstTiebreak: null, secondTiebreak: null, matchTiebreak: false },
          ],
        },
        result: "6–5(4) 5–6(3) 2–1",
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

export const EachState: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  play: async ({ canvas }) => {
    const rows = within(canvas.getByRole("list", { name: gameListWords.divisionGames(1) })).getAllByRole("listitem");
    await expect(rows).toHaveLength(8);
    await expect(within(rows[0]).getByRole("link", { name: "Alex Hart v Dev Shah" })).toHaveAttribute("href", "/games/g1");
    await expect(rows[0]).toHaveTextContent(/^Alex Hart v Dev Shah6–4$/);
    // Too long to sit beside the names on a phone, so under them.
    await expect(rows[1]).toHaveTextContent(
      new RegExp(`^Priya Featherstone v Dev Shah${gameStatusWords.retirement}6–5\\(4\\) 5–6\\(3\\) 2–1$`),
    );
    await expect(rows[2]).toHaveTextContent(`${gameStatusWords.pending}${arrangeWords.agreedFor("Sat 21 Nov, 19:00 · Court 2")}`);
    await expect(rows[3]).toHaveTextContent(new RegExp(`^Dev Shah v Bea Moss${gameListWords.notPlayedYet}$`));
    await expect(rows[4]).toHaveTextContent(new RegExp(`^Dev Shah v Cara Diaz${arrangeWords.agreedFor("Sun 22 Nov")}$`));
    await expect(rows[5]).toHaveTextContent(new RegExp(`^Alex Hart v Cara Diaz${gameStatusWords.pending}$`));
    // Someone left: it won't be played, whatever was agreed.
    await expect(rows[6]).toHaveTextContent(new RegExp(`^Alex Hart v Tom Hill${gameStatusWords.withdrawn}$`));
    await expect(rows[7]).toHaveTextContent(gameStatusWords.void);
  },
};
