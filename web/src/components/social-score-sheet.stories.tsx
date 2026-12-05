import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import { SocialScoreSheet } from "./social-score-sheet";
import { CLUB_NIGHT_DRAW, CLUB_NIGHT_ID, FRIDAY_ID, RIVER_SCORED_DRAW } from "./social-story-data";

const [clubNightGame] = CLUB_NIGHT_DRAW.rounds[0].games;

const meta = {
  title: "Socials/SocialScoreSheet",
  component: SocialScoreSheet,
  // Club Night's round 1, a full redraw: Pat, a guest, and Alex against Jo and Nia, no score yet.
  args: {
    socialId: CLUB_NIGHT_ID,
    date: "2026-11-26",
    manage: false,
    round: 1,
    court: "Court 1",
    game: clubNightGame,
    river: false,
  },
} satisfies Meta<typeof SocialScoreSheet>;
export default meta;
type Story = StoryObj<typeof meta>;

/**
 * Putting a score in (#16, PR 7): the button says which game, and opens a sheet with a box for each side's games,
 * labelled by its names, a guest's too. Outside the river a level score is fine, so the sheet says nothing of it.
 */
export const PutItIn: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Put the score in, round 1, Court 1" }));
    const sheet = within(canvasElement.ownerDocument.body).getByRole("dialog", { name: "Round 1 · Court 1" });
    await expect(sheet).toHaveTextContent("How many games did each side win?");
    await expect(sheet).not.toHaveTextContent("level");
    const [pats, jos] = [
      within(sheet).getByRole("spinbutton", { name: "Pat Visitor and Alex Morgan" }),
      within(sheet).getByRole("spinbutton", { name: "Jo Bennett and Nia Brooks" }),
    ];
    await expect(pats).toBeVisible();
    await userEvent.type(pats, "6");
    await userEvent.type(jos, "4");
    await expect(jos).toHaveValue(4);
    // Saving closes the sheet, as any sheet's form does, and the page comes back with the score.
    await userEvent.click(within(sheet).getByRole("button", { name: "Save the score" }));
    await expect(sheet).not.toHaveAttribute("open");
  },
};

/** In the river: a game can't end level, and the sheet says to settle it on court first. Changing starts from the score. */
export const ChangeInTheRiver: Story = {
  args: {
    socialId: FRIDAY_ID,
    date: "2026-11-20",
    game: RIVER_SCORED_DRAW.rounds[0].games[0],
    river: true,
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Change the score, round 1, Court 1" }));
    const sheet = within(canvasElement.ownerDocument.body).getByRole("dialog", { name: "Round 1 · Court 1" });
    await expect(sheet).toHaveTextContent("A river game can't end level: settle it on court first.");
    await expect(within(sheet).getByRole("spinbutton", { name: "Alex Morgan and Sam Morgan" })).toHaveValue(6);
    await expect(within(sheet).getByRole("spinbutton", { name: "Nia Brooks and Ella Grant" })).toHaveValue(4);
  },
};

/** On a court's narrow card, for its managers: a word on the button, and the same sheet. */
export const Short: Story = {
  args: { manage: true, short: true },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("button", { name: "Score, round 1, Court 1" })).toBeVisible();
  },
};

/**
 * A partner to a line, and the boxes in line (the owner's review of #349): a long name takes more lines on its side,
 * and both boxes still start at the same height, under their labels.
 */
export const LongNamesLineUp: Story = {
  args: {
    game: {
      ...clubNightGame,
      side1: [
        { ...clubNightGame.side1[0], name: "Bartholomew Featherstonehaugh-Cholmondeley" },
        { ...clubNightGame.side1[1], name: "Wilhelmina Fotheringay-Phipps" },
      ],
    },
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Put the score in, round 1, Court 1" }));
    const sheet = within(within(canvasElement.ownerDocument.body).getByRole("dialog", { name: "Round 1 · Court 1" }));
    const [long, short] = sheet.getAllByRole("spinbutton");
    await expect(long).toHaveAccessibleName("Bartholomew Featherstonehaugh-Cholmondeley and Wilhelmina Fotheringay-Phipps");
    await expect(long.getBoundingClientRect().top).toBe(short.getBoundingClientRect().top);
    const [jo, nia] = [sheet.getByText("Jo Bennett"), sheet.getByText("Nia Brooks")];
    await expect(nia.getBoundingClientRect().top).toBeGreaterThan(jo.getBoundingClientRect().top);
  },
};
