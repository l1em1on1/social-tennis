import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
import { NextSocialCard } from "./next-social-card";
import { CLUB_NIGHT_ID, FRIDAY_WEEK, PLAYERS, weekOf, yours } from "./social-story-data";

const meta = {
  title: "Home/NextSocialCard",
  component: NextSocialCard,
  args: { week: weekOf(), playerId: PLAYERS.alex.id },
} satisfies Meta<typeof NextSocialCard>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Home's card for the Player's next social (#15): when, their place, the week's note, and the way to it. */
export const Playing: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("region", { name: "Your next social" })).toBeVisible();
    await expect(canvas.getByText("Thursday Club Night")).toBeVisible();
    await expect(canvas.getByText("Thursday 26 November 2026, 19:00–21:00")).toBeVisible();
    await expect(canvas.getByText("You're playing")).toBeVisible();
    await expect(canvas.getByText("Open")).toBeVisible();
    await expect(canvas.getByRole("link", { name: "See the week" })).toHaveAttribute("href", `/socials/${CLUB_NIGHT_ID}/weeks/2026-11-26`);
  },
};

/** In line for a place: Ella waits first. */
export const Waiting: Story = {
  args: { week: weekOf({ yourPlayers: [yours(PLAYERS.ella, "In", { singles: true })] }), playerId: PLAYERS.ella.id },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Waiting: 1st")).toBeVisible();
  },
};

/** A Maybe, never given a place. */
export const Maybe: Story = {
  args: { playerId: PLAYERS.sam.id },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Maybe")).toBeVisible();
  },
};

/** In, with too few for a court so far: the card says what's missing. */
export const NotEnoughYet: Story = {
  args: { week: { ...FRIDAY_WEEK, yourPlayers: [yours(PLAYERS.nia, "In")] }, playerId: PLAYERS.nia.id },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("You're in")).toBeVisible();
    await expect(canvas.getByText("Not enough in for a court yet: four make one.")).toBeVisible();
  },
};

/** Under way. */
export const UnderWay: Story = {
  args: { week: weekOf({ status: "Started", note: null }) },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Under way")).toBeVisible();
    await expect(canvas.getByText("You're playing")).toBeVisible();
  },
};
