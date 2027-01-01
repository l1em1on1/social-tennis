import { socialDrawWords } from "@/words/social-draw";
import { socialScoreWords } from "@/words/social-scores";
import { courtName } from "@/words/courts";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, waitFor, within } from "storybook/test";
import { SocialNight } from "./social-night";
import {
  CLUB_NIGHT_DRAW,
  EMPTY_PLACE_DRAW,
  FRIDAY_ID,
  CLUB_NIGHT_COURTS_DRAW,
  PLAYERS,
  RIVER_DRAW,
  RIVER_SCORED_DRAW,
  roundsIn,
  yours,
} from "./social-story-data";

const meta = {
  title: "Socials/SocialNight",
  component: SocialNight,
  // Club Night's open week, drawn on its one court: Alex plays all four rounds. Sam, on the same login, is a Maybe.
  args: {
    players: [{ ...yours(PLAYERS.alex, "In"), rounds: roundsIn(CLUB_NIGHT_DRAW, PLAYERS.alex.id) }, yours(PLAYERS.sam, "Maybe")],
  },
  // On a card's surface, as the draw's card puts it.
  decorators: [
    (Story) => (
      <div className="rounded-md bg-surface p-4 shadow-card">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof SocialNight>;
export default meta;
type Story = StoryObj<typeof meta>;
type Canvas = Parameters<NonNullable<Story["play"]>>[0]["canvas"];

const cards = (canvas: Canvas, name: string): string[] =>
  within(canvas.getByRole("list", { name: `${name}'s night` }))
    .getAllByRole("listitem")
    .map((card) =>
      // The card's own lines: not the words in its score's sheet.
      [...card.querySelectorAll(":scope > p, :scope > .mt-auto > p")]
        .map((line) => (line.textContent ?? "").replace(/\s+/g, " ").trim())
        .join(" / "),
    );

const row = (canvas: Canvas, name: string): HTMLElement => canvas.getByRole("list", { name: `${name}'s night` });

export const YourNight: Story = {
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByRole("heading", { name: "Alex Morgan's night" })).toBeVisible();
    await expect(cards(canvas, "Alex Morgan")).toEqual([
      "19:00 Round 1 / Court 3 / with Pat Visitor / vagainst Jo Bennett & Nia Brooks",
      "19:30 Round 2 / Court 3 / with Jo Bennett / vagainst Pat Visitor & Nia Brooks",
      "20:00 Round 3 / Court 3 / with Pat Visitor / vagainst Jo Bennett & Nia Brooks",
      "20:30 Round 4 / Court 3 / with Jo Bennett / vagainst Pat Visitor & Nia Brooks",
    ]);
    await expect(canvas.queryByRole("heading", { name: "Sam Morgan's night" })).toBeNull();
    await expect(row(canvas, "Alex Morgan")).toHaveAttribute("tabindex", "0");

    const earlier = await canvas.findByRole("button", { name: socialDrawWords.earlier("Alex Morgan") });
    await expect(earlier).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(canvas.getByRole("button", { name: socialDrawWords.later("Alex Morgan") }));
    await waitFor(() => expect(row(canvas, "Alex Morgan").scrollLeft).toBeGreaterThan(0));
    await waitFor(() => expect(earlier).toHaveAttribute("aria-disabled", "false"));

    // Tabbed to while it fades both ways, the row shows its ring: on its wrapper, since the fade's mask would clip
    // its own.
    const night = row(canvas, "Alex Morgan");
    await userEvent.tab();
    await expect(night).toHaveFocus();
    await expect(getComputedStyle(night).maskImage).not.toBe("none");
    await expect(getComputedStyle(night.parentElement!).outlineStyle).toBe("solid");
    await expect(getComputedStyle(night).outlineStyle).toBe("none");
  },
};

export const TwoPlayersOnTwoCourts: Story = {
  args: {
    players: [
      { ...yours(PLAYERS.ella, "In", { singles: true }), rounds: roundsIn(CLUB_NIGHT_COURTS_DRAW, PLAYERS.ella.id) },
      { ...yours(PLAYERS.chris, "In", { singles: true }), rounds: roundsIn(CLUB_NIGHT_COURTS_DRAW, PLAYERS.chris.id) },
    ],
  },
  play: async ({ canvas }) => {
    await expect(cards(canvas, "Ella Grant")).toEqual([
      "19:00 Round 1 / Court 4 singles / vagainst Chris Lee",
      "19:30 Round 2 / Court 4 singles / vagainst Nia Brooks",
    ]);
    await expect(cards(canvas, "Chris Lee")).toEqual([
      "19:00 Round 1 / Court 4 singles / vagainst Ella Grant",
      "19:30 Round 2 / Court 3 / with Pat Visitor / vagainst Jo Bennett & Alex Morgan",
    ]);
  },
};

export const AgainstAnEmptyPlace: Story = {
  args: { players: [{ ...yours(PLAYERS.ella, "In", { singles: true }), rounds: roundsIn(EMPTY_PLACE_DRAW, PLAYERS.ella.id) }] },
  play: async ({ canvas }) => {
    await expect(cards(canvas, "Ella Grant")[0]).toBe("19:00 Round 1 / Court 4 / with Chris Lee / vagainst Alex Morgan & an empty place");
  },
};

export const River: Story = {
  args: { players: [{ ...yours(PLAYERS.alex, "In"), rounds: roundsIn(RIVER_DRAW, PLAYERS.alex.id) }] },
  play: async ({ canvas }) => {
    await expect(cards(canvas, "Alex Morgan")).toEqual(["10:00 Round 1 / Court 1 / with Sam Morgan / vagainst Nia Brooks & Ella Grant"]);
    const list = row(canvas, "Alex Morgan");
    const padding = Number.parseFloat(getComputedStyle(list).paddingLeft) + Number.parseFloat(getComputedStyle(list).paddingRight);
    await expect(within(list).getByRole("listitem").getBoundingClientRect().width).toBeCloseTo(list.clientWidth - padding, 0);
    await expect(canvas.queryByRole("button", { name: /rounds$/ })).toBeNull();
  },
};

export const WithScores: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  args: {
    players: [{ ...yours(PLAYERS.alex, "In"), rounds: roundsIn(RIVER_SCORED_DRAW, PLAYERS.alex.id) }],
    scoring: { socialId: FRIDAY_ID, date: "2026-11-20", draw: RIVER_SCORED_DRAW },
  },
  play: async ({ canvas }) => {
    await expect(cards(canvas, "Alex Morgan")).toEqual([
      "10:00 Round 1 / Court 1 / with Sam Morgan / vagainst Nia Brooks & Ella Grant / Won 6–4",
      "10:20 Round 2 / Court 1 / with Ella Grant / vagainst Nia Brooks & Sam Morgan",
    ]);
    await expect(
      canvas.getByRole("button", {
        name: socialScoreWords.buttonLabel({ button: socialScoreWords.change.full, round: 1, court: courtName(1) }),
      }),
    ).toBeVisible();
    await expect(
      canvas.getByRole("button", {
        name: socialScoreWords.buttonLabel({ button: socialScoreWords.add.full, round: 2, court: courtName(1) }),
      }),
    ).toBeVisible();
  },
};

export const ScoreFromTheOtherSide: Story = {
  args: { players: [{ ...yours(PLAYERS.nia, "In"), rounds: roundsIn(RIVER_SCORED_DRAW, PLAYERS.nia.id) }] },
  play: async ({ canvas }) => {
    await expect(cards(canvas, "Nia Brooks")[0]).toContain("Lost 4–6");
    // With nowhere to send a score, the cards show it, and nothing to tap.
    await expect(canvas.queryAllByRole("button")).toEqual([]);
  },
};

export const LongNames: Story = {
  args: {
    players: [
      {
        ...yours(PLAYERS.alex, "In"),
        rounds: roundsIn(CLUB_NIGHT_DRAW, PLAYERS.alex.id).map((round) => ({
          ...round,
          opponents: round.opponents.map((place) => ({ ...place, name: `${place.name} Featherstonehaugh-Cholmondeley` })),
        })),
      },
    ],
  },
  play: async ({ canvas, canvasElement }) => {
    await expect(cards(canvas, "Alex Morgan")[0]).toContain("Featherstonehaugh-Cholmondeley");
    const page = canvasElement.ownerDocument.documentElement;
    await expect(page.scrollWidth).toBeLessThanOrEqual(page.clientWidth);
  },
};
