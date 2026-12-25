import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import { SocialRatingCard } from "./social-rating-card";
import { PLAYERS } from "./social-story-data";

const meta = {
  title: "Socials/SocialRatingCard",
  component: SocialRatingCard,
  args: { ratings: [{ playerId: PLAYERS.alex.id, name: PLAYERS.alex.name, rating: 1823, games: 14 }] },
} satisfies Meta<typeof SocialRatingCard>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A member's one Player with games in the Social. */
export const One: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { name: "Your rating here" })).toBeVisible();
    await expect(canvas.getByRole("listitem")).toHaveTextContent("Alex Morgan 1823 from 14 games");
  },
};

/** A login with two Players there, one with a single game so far. */
export const Two: Story = {
  args: { ratings: [...meta.args.ratings, { playerId: PLAYERS.sam.id, name: PLAYERS.sam.name, rating: 988, games: 1 }] },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { name: "Your ratings here" })).toBeVisible();
    await expect(within(canvas.getByRole("list")).getAllByRole("listitem")[1]).toHaveTextContent("Sam Morgan 988 from 1 game");
  },
};

/** No game with a score there yet: no card at all. */
export const None: Story = {
  args: { ratings: [] },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("heading")).toBeNull();
  },
};
