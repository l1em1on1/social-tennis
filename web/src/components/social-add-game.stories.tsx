import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import { SocialAddGame } from "./social-add-game";
import {
  CLUB_NIGHT_COURTS,
  CLUB_NIGHT_COURTS_DRAW,
  FRIDAY_ID,
  KEPT_ROUND_DRAW,
  PLAYERS,
  RIVER_SCORED_DRAW,
  courtsOf,
} from "./social-story-data";

const meta = {
  title: "Socials/SocialAddGame",
  component: SocialAddGame,
  // Friday Mornings under way, as Alex sees it: round 1's score in, round 2 worked out.
  args: {
    socialId: FRIDAY_ID,
    date: "2026-11-20",
    manage: false,
    draw: RIVER_SCORED_DRAW,
    courts: courtsOf(1, 2),
    yours: new Set([PLAYERS.alex.id]),
  },
} satisfies Meta<typeof SocialAddGame>;
export default meta;
type Story = StoryObj<typeof meta>;
type Body = ReturnType<typeof within>;

const sheetOf = (canvasElement: HTMLElement): Body =>
  within(within(canvasElement.ownerDocument.body).getByRole("dialog", { name: "Add a game" }));

/**
 * A game added by picking its players (#16, PR 7): its round (the next one, to start with) and court, two a side on a
 * doubles court from the names in the draw, Alex on the first side to start with, then each side's games.
 */
export const AsAMember: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Add a game you played" }));
    const sheet = sheetOf(canvasElement);
    await expect(sheet.getByLabelText("Round")).toHaveValue("3");
    await expect(sheet.getByLabelText("Court")).toHaveValue("1");
    const one = within(sheet.getByRole("group", { name: "One side" }));
    await expect(one.getByLabelText("First player")).toHaveDisplayValue("Alex Morgan");
    await expect(one.getByLabelText("Partner")).toBeVisible();
    await expect([...(one.getByLabelText("Partner") as HTMLSelectElement).options].map((option) => option.textContent)).toEqual([
      "Pick a player…",
      "Alex Morgan",
      "Ella Grant",
      "Nia Brooks",
      "Sam Morgan",
    ]);
    await expect(within(sheet.getByRole("group", { name: "The other side" })).getByLabelText("Games won")).toBeVisible();
    await expect(sheet.getByRole("button", { name: "Add the game" })).toBeVisible();
  },
};

/** For its managers: "Add a game", and nobody picked to start with. */
export const AsAManager: Story = {
  args: { manage: true, yours: new Set() },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Add a game" }));
    await expect(within(sheetOf(canvasElement).getByRole("group", { name: "One side" })).getByLabelText("First player")).toHaveValue("");
  },
};

/**
 * A round with a score keeps who played it (#349 review): Pat played round 1 and has left since, and Ella has Pat's
 * place now. Picking round 1 offers Pat, as round 1 was played; round 2, Ella.
 */
export const AKeptRound: Story = {
  args: { manage: true, draw: KEPT_ROUND_DRAW, yours: new Set() },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Add a game" }));
    const sheet = sheetOf(canvasElement);
    const options = () =>
      [...(within(sheet.getByRole("group", { name: "One side" })).getByLabelText("First player") as HTMLSelectElement).options].map(
        (option) => option.textContent,
      );
    await expect(sheet.getByLabelText("Round")).toHaveValue("2");
    await expect(options()).toContain("Ella Grant");
    await userEvent.selectOptions(sheet.getByLabelText("Round"), "Round 1");
    await expect(options()).toContain("Pat Visitor (guest)");
    await expect(options()).not.toContain("Ella Grant");
  },
};

/** A singles court beside the river: picking it asks for one a side, the courts by their numbers at the club (#352). */
export const OnASinglesCourt: Story = {
  args: { draw: { ...CLUB_NIGHT_COURTS_DRAW, roundCount: 4 }, courts: CLUB_NIGHT_COURTS, yours: new Set([PLAYERS.ella.id]) },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Add a game you played" }));
    const sheet = sheetOf(canvasElement);
    await userEvent.selectOptions(sheet.getByLabelText("Court"), "Court 4 · singles");
    const one = within(sheet.getByRole("group", { name: "One side" }));
    await expect(one.getByLabelText("Player")).toBeVisible();
    await expect(one.queryByLabelText("Partner")).toBeNull();
  },
};
