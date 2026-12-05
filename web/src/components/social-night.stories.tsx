import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, waitFor, within } from "storybook/test";
import { SocialNight } from "./social-night";
import {
  CLUB_NIGHT_DRAW,
  EMPTY_PLACE_DRAW,
  FRIDAY_ID,
  NAMED_COURTS_DRAW,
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

/** A Player's cards, in order, each as its words read. */
const cards = (canvas: Canvas, name: string) =>
  within(canvas.getByRole("list", { name: `${name}'s night` }))
    .getAllByRole("listitem")
    .map((card) =>
      // The card's own lines: not the words in its score's sheet.
      [...card.querySelectorAll(":scope > p")].map((line) => (line.textContent ?? "").replace(/\s+/g, " ").trim()).join(" / "),
    );

/** The row of a Player's cards: it scrolls sideways when they don't all fit. */
const row = (canvas: Canvas, name: string) => canvas.getByRole("list", { name: `${name}'s night` });

/**
 * Your night (#343, design 2): each round a card, its time large, the round, the court, "with" a partner and "v" the
 * other side, the guest by name. Sam, a Maybe, has no night; the row of cards takes focus to scroll by keyboard.
 * Four cards don't fit a phone, so ‹ and › beside the heading move them a card at a time, earlier unavailable at the
 * first (owner's review of #347).
 */
export const YourNight: Story = {
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByRole("heading", { name: "Alex Morgan's night" })).toBeVisible();
    await expect(cards(canvas, "Alex Morgan")).toEqual([
      "19:00 Round 1 / Court 1 / with Pat Visitor / vagainst Jo Bennett & Nia Brooks",
      "19:30 Round 2 / Court 1 / with Jo Bennett / vagainst Pat Visitor & Nia Brooks",
      "20:00 Round 3 / Court 1 / with Pat Visitor / vagainst Jo Bennett & Nia Brooks",
      "20:30 Round 4 / Court 1 / with Jo Bennett / vagainst Pat Visitor & Nia Brooks",
    ]);
    await expect(canvas.queryByRole("heading", { name: "Sam Morgan's night" })).toBeNull();
    await expect(row(canvas, "Alex Morgan")).toHaveAttribute("tabindex", "0");

    const earlier = await canvas.findByRole("button", { name: "Alex Morgan's earlier rounds" });
    await expect(earlier).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(canvas.getByRole("button", { name: "Alex Morgan's later rounds" }));
    await waitFor(() => expect(row(canvas, "Alex Morgan").scrollLeft).toBeGreaterThan(0));
    await waitFor(() => expect(earlier).toHaveAttribute("aria-disabled", "false"));

    // Tabbed to while it fades both ways, the row shows its ring: on its wrapper, since the fade's mask would clip
    // its own (#347 review).
    const night = row(canvas, "Alex Morgan");
    await userEvent.tab();
    await expect(night).toHaveFocus();
    await expect(getComputedStyle(night).maskImage).not.toBe("none");
    await expect(getComputedStyle(night.parentElement!).outlineStyle).toBe("solid");
    await expect(getComputedStyle(night).outlineStyle).toBe("none");
  },
};

/**
 * Two Players on one login, both in the draw, on courts its managers named (#120): a night each, by the court's name.
 * A singles turn says "singles", and has nobody "with" them.
 */
export const TwoPlayersOnNamedCourts: Story = {
  args: {
    players: [
      { ...yours(PLAYERS.ella, "In", { singles: true }), rounds: roundsIn(NAMED_COURTS_DRAW, PLAYERS.ella.id) },
      { ...yours(PLAYERS.chris, "In", { singles: true }), rounds: roundsIn(NAMED_COURTS_DRAW, PLAYERS.chris.id) },
    ],
  },
  play: async ({ canvas }) => {
    await expect(cards(canvas, "Ella Grant")).toEqual([
      "19:00 Round 1 / Astro 4 singles / vagainst Chris Lee",
      "19:30 Round 2 / Astro 4 singles / vagainst Nia Brooks",
    ]);
    await expect(cards(canvas, "Chris Lee")).toEqual([
      "19:00 Round 1 / Astro 4 singles / vagainst Ella Grant",
      "19:30 Round 2 / Astro 3 / with Pat Visitor / vagainst Jo Bennett & Alex Morgan",
    ]);
  },
};

/** An empty place across the net, after someone left with nobody waiting (#16): said as one. */
export const AgainstAnEmptyPlace: Story = {
  args: { players: [{ ...yours(PLAYERS.ella, "In", { singles: true }), rounds: roundsIn(EMPTY_PLACE_DRAW, PLAYERS.ella.id) }] },
  play: async ({ canvas }) => {
    await expect(cards(canvas, "Ella Grant")[0]).toBe("19:00 Round 1 / Court 2 / with Chris Lee / vagainst Alex Morgan & an empty place");
  },
};

/**
 * The river, round 1 only (#16): one card; the draw's card says how the rest of the night goes. It fills the row,
 * with nothing to scroll and no arrows (owner's review of #347).
 */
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

/**
 * Scores in the river (#16, PR 7): round 1's from Alex's side, "Won 6–4", and a button to change it; round 2's to put
 * in. Each button says which round and court, for a screen reader among several.
 */
export const WithScores: Story = {
  args: {
    players: [{ ...yours(PLAYERS.alex, "In"), rounds: roundsIn(RIVER_SCORED_DRAW, PLAYERS.alex.id) }],
    scoring: { socialId: FRIDAY_ID, date: "2026-11-20", draw: RIVER_SCORED_DRAW },
  },
  play: async ({ canvas }) => {
    await expect(cards(canvas, "Alex Morgan")).toEqual([
      "10:00 Round 1 / Court 1 / with Sam Morgan / vagainst Nia Brooks & Ella Grant / Won 6–4",
      "10:20 Round 2 / Court 1 / with Ella Grant / vagainst Nia Brooks & Sam Morgan",
    ]);
    await expect(canvas.getByRole("button", { name: "Change the score, round 1, Court 1" })).toBeVisible();
    await expect(canvas.getByRole("button", { name: "Put the score in, round 2, Court 1" })).toBeVisible();
  },
};

/** Nia's side lost: the same score, from the other side, is "Lost 4–6". */
export const ScoreFromTheOtherSide: Story = {
  args: { players: [{ ...yours(PLAYERS.nia, "In"), rounds: roundsIn(RIVER_SCORED_DRAW, PLAYERS.nia.id) }] },
  play: async ({ canvas }) => {
    await expect(cards(canvas, "Nia Brooks")[0]).toContain("Lost 4–6");
    // With nowhere to send a score, the cards show it, and nothing to tap.
    await expect(canvas.queryAllByRole("button")).toEqual([]);
  },
};

/** A court with a long name, and a long name across the net: they wrap on the card, and nothing runs off a phone. */
export const LongNames: Story = {
  args: {
    players: [
      {
        ...yours(PLAYERS.alex, "In"),
        rounds: roundsIn(CLUB_NIGHT_DRAW, PLAYERS.alex.id).map((round) => ({
          ...round,
          courtName: "The Clubhouse Court by the Car Park",
          opponents: round.opponents.map((place) => ({ ...place, name: `${place.name} Featherstonehaugh-Cholmondeley` })),
        })),
      },
    ],
  },
  play: async ({ canvas, canvasElement }) => {
    await expect(cards(canvas, "Alex Morgan")[0]).toContain("The Clubhouse Court by the Car Park");
    const page = canvasElement.ownerDocument.documentElement;
    await expect(page.scrollWidth).toBeLessThanOrEqual(page.clientWidth);
  },
};
