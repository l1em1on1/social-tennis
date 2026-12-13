import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import { ClubPlayersGone } from "./club-players-gone";

const meta = {
  title: "Manage/ClubPlayersGone",
  component: ClubPlayersGone,
  args: {
    leagues: [
      { id: "00000000-0000-4000-8000-000000000061", name: "Winter Doubles", players: ["Ben Whitfield"] },
      { id: "00000000-0000-4000-8000-000000000062", name: "Summer Singles", players: ["Alex Carter", "Former player"] },
    ],
  },
} satisfies Meta<typeof ClubPlayersGone>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A Club's manager sees each League where someone no longer in the Club holds a place, naming them, and opens its page. */
export const PlacesHeld: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { name: "Left the club, still in a league" })).toBeVisible();
    const rows = canvas.getAllByRole("listitem");
    await expect(rows).toHaveLength(2);
    await expect(within(rows[0]).getByRole("link", { name: "Winter Doubles" })).toHaveAttribute(
      "href",
      "/manage/leagues/00000000-0000-4000-8000-000000000061",
    );
    await expect(rows[0]).toHaveTextContent("Ben Whitfield");
    await expect(rows[1]).toHaveTextContent("Alex Carter, Former player");
  },
};
