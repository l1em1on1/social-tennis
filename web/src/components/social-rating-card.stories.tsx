import { socialWords } from "@/words/socials";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import { SocialRatingCard } from "./social-rating-card";
import { PLAYERS } from "./social-story-data";

const meta = {
  title: "Socials/SocialRatingCard",
  component: SocialRatingCard,
  args: { ratings: [{ playerId: PLAYERS.alex.id, name: PLAYERS.alex.name, rating: 1823, games: 14 }], membersSee: true },
} satisfies Meta<typeof SocialRatingCard>;
export default meta;
type Story = StoryObj<typeof meta>;

export const One: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { name: socialWords.rating })).toBeVisible();
    await expect(canvas.getByRole("listitem")).toHaveTextContent(`Alex Morgan 1823 ${socialWords.fromGames(14)}`);
    await expect(canvas.getByText(socialWords.ratingSeen.byMembers, { exact: false })).toBeVisible();
  },
};

export const Two: Story = {
  args: { ratings: [...meta.args.ratings, { playerId: PLAYERS.sam.id, name: PLAYERS.sam.name, rating: 988, games: 1 }] },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { name: socialWords.ratings })).toBeVisible();
    await expect(within(canvas.getByRole("list")).getAllByRole("listitem")[1]).toHaveTextContent(
      `Sam Morgan 988 ${socialWords.fromGames(1)}`,
    );
  },
};

export const HiddenFromMembers: Story = {
  args: { membersSee: false },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(socialWords.ratingSeen.byManagers, { exact: false })).toBeVisible();
  },
};

export const None: Story = {
  args: { ratings: [] },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("heading")).toBeNull();
  },
};
