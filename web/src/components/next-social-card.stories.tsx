import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
import { NextSocialCard } from "./next-social-card";
import {
  CLUB_NIGHT_DRAW,
  CLUB_NIGHT_ID,
  EMPTY_PLACE_DRAW,
  EMPTY_PLACE_LIST,
  FRIDAY_WEEK,
  CLUB_NIGHT_COURTS,
  CLUB_NIGHT_COURTS_DRAW,
  CLUB_NIGHT_COURTS_LIST,
  PLAYERS,
  roundsIn,
  weekOf,
  yours,
} from "./social-story-data";

const meta = {
  title: "Home/NextSocialCard",
  component: NextSocialCard,
  args: { week: weekOf(), playerId: PLAYERS.alex.id },
} satisfies Meta<typeof NextSocialCard>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Home's card for the Player's next social: when, their place, the week's note, and the way to it. */
export const Playing: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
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

export const UnderWay: Story = {
  args: { week: weekOf({ status: "Started", note: null }) },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Under way")).toBeVisible();
    await expect(canvas.getByText("You're playing")).toBeVisible();
  },
};

/** The draw's made: the card says where and when the Player starts, their first round's court and time. */
export const WithACourt: Story = {
  args: {
    week: weekOf({
      status: "Started",
      draw: CLUB_NIGHT_DRAW,
      yourPlayers: [{ ...yours(PLAYERS.alex, "In"), rounds: roundsIn(CLUB_NIGHT_DRAW, PLAYERS.alex.id) }],
    }),
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("You're playing")).toBeVisible();
    await expect(canvas.getByText("First up: Court 3 at 19:00.")).toBeVisible();
  },
};

/** Club Night on its courts 3 and 4: the card says the court by its number. Ella starts on the singles court. */
export const OnTheSinglesCourt: Story = {
  args: {
    week: weekOf({
      courts: CLUB_NIGHT_COURTS,
      list: CLUB_NIGHT_COURTS_LIST,
      draw: CLUB_NIGHT_COURTS_DRAW,
      yourPlayers: [{ ...yours(PLAYERS.ella, "In", { singles: true }), rounds: roundsIn(CLUB_NIGHT_COURTS_DRAW, PLAYERS.ella.id) }],
    }),
    playerId: PLAYERS.ella.id,
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("First up: Court 4 at 19:00.")).toBeVisible();
  },
};

/**
 * After someone left with nobody waiting, the draw keeps its places: Ella holds one though the list's cut by the
 * courts leaves her waiting, so the card says she's playing, and where she starts.
 */
export const InTheDrawPastTheCut: Story = {
  args: {
    week: weekOf({
      courts: CLUB_NIGHT_COURTS,
      list: EMPTY_PLACE_LIST,
      draw: EMPTY_PLACE_DRAW,
      yourPlayers: [{ ...yours(PLAYERS.ella, "In", { singles: true }), rounds: roundsIn(EMPTY_PLACE_DRAW, PLAYERS.ella.id) }],
    }),
    playerId: PLAYERS.ella.id,
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("You're playing")).toBeVisible();
    await expect(canvas.queryByText(/Waiting/)).toBeNull();
    await expect(canvas.getByText("First up: Court 4 at 19:00.")).toBeVisible();
  },
};
