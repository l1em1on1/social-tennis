import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import { SocialList, type SocialListEntry } from "./social-list";

/** The nth entry's id. */
const id = (n: number): string => `00000000-0000-4000-8000-0000000006${String(n).padStart(2, "0")}`;

/** A name on the list as members see it: no Level, gender or Rating. */
const player = (n: number, name: string, singles = false, socialRating: number | null = null): SocialListEntry => ({
  id: id(n),
  playerId: `00000000-0000-4000-8000-0000000007${String(n).padStart(2, "0")}`,
  name,
  guest: false,
  happyToPlaySingles: singles,
  socialRating,
  details: null,
});

/** A guest on the list, as a member sees them. */
const guest = (n: number, name: string): SocialListEntry => ({
  id: id(n),
  playerId: null,
  name,
  guest: true,
  happyToPlaySingles: false,
  socialRating: null,
  details: null,
});

const JO = player(1, "Jo Bennett");
const NIA = player(2, "Nia Brooks", true);
const ALEX = player(3, "Alex Morgan");
const PAT = guest(4, "Pat Visitor");
const ELLA = player(5, "Ella Grant", true);
const CHRIS = player(6, "Chris Lee", true);
const SAM = player(7, "Sam Morgan");

const meta = {
  title: "Socials/SocialList",
  component: SocialList,
  // One court this week: four play, two wait, and a Maybe.
  args: {
    date: "2026-11-26",
    courts: 1,
    singles: "Allowed",
    ins: [JO, NIA, ALEX, PAT, ELLA, CHRIS],
    maybes: [SAM],
    cut: { playing: 4, doublesCourts: 1, singlesCourts: 0 },
  },
} satisfies Meta<typeof SocialList>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The names on a list, in order, each with its place and its Guest badge. */
const names = (canvas: Parameters<NonNullable<Story["play"]>>[0]["canvas"], list: string): string[] =>
  within(canvas.getByRole("list", { name: list }))
    .getAllByRole("listitem")
    .map((row) => (row.querySelector("p")?.textContent ?? "").replace(/\s+/g, " ").trim());

/**
 * As members see it: playing cut from the top by its one court, names only, with the Guest badge, and nothing to tap.
 * The line of those waiting counts from its first, as a member's own place says it ("Waiting: 1st").
 */
export const ForMembers: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  play: async ({ canvas }) => {
    await expect(names(canvas, "Playing")).toEqual(["1. Jo Bennett", "2. Nia Brooks", "3. Alex Morgan", "4. Pat Visitor Guest"]);
    await expect(names(canvas, "Waiting")).toEqual(["1. Ella Grant", "2. Chris Lee"]);
    await expect(within(canvas.getByRole("list", { name: "Maybes" })).getByRole("listitem")).toHaveTextContent("Sam Morgan");
    await expect(canvas.getByRole("heading", { name: /Playing \(4\)/ })).toHaveTextContent("1 doubles court, of 1 court");
    await expect(canvas.queryByText(/rating|level/i)).toBeNull();
    await expect(canvas.queryAllByRole("button")).toEqual([]);
  },
};

/**
 * In a Social that keeps scores: each Player's rating in it beside their name, and a line saying what it is. A guest has
 * none, nor someone with no game there yet.
 */
export const WithRatings: Story = {
  args: {
    ins: [player(1, "Jo Bennett", false, 1823), player(2, "Nia Brooks", true), ALEX, PAT, player(5, "Ella Grant", true, 988)],
    maybes: [player(7, "Sam Morgan", false, 1012)],
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("The number by a name is their rating in this social, from its scores alone.")).toBeVisible();
    /** The rows of a list, in order, as a screen reader hears them. */
    const said = (list: string): string[] =>
      within(canvas.getByRole("list", { name: list }))
        .getAllByRole("listitem")
        .map((row) => (row.textContent ?? "").replace(/\s+/g, " ").trim());
    await expect(said("Playing")).toEqual(["1. Jo Bennett rating 1823", "2. Nia Brooks", "3. Alex Morgan", "4. Pat Visitor Guest"]);
    await expect(said("Waiting")).toEqual(["1. Ella Grant rating 988"]);
    await expect(said("Maybes")).toEqual(["Sam Morgan rating 1012"]);
  },
};

/**
 * A week that's off, as members see it: the list is kept for its coming back, but nobody plays, so it's the Ins in
 * order, with no places or courts.
 */
export const Off: Story = {
  args: { ins: [JO, NIA, ALEX, PAT, ELLA], off: true },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { name: /^In \(5\)/ })).toHaveTextContent("it's off, so nobody plays");
    await expect(names(canvas, "In")).toEqual([
      "1. Jo Bennett",
      "2. Nia Brooks",
      "3. Alex Morgan",
      "4. Pat Visitor Guest",
      "5. Ella Grant",
    ]);
    await expect(canvas.queryByRole("list", { name: "Playing" })).toBeNull();
    await expect(canvas.queryByRole("list", { name: "Waiting" })).toBeNull();
    await expect(canvas.queryByText(/court/)).toBeNull();
    await expect(within(canvas.getByRole("list", { name: "Maybes" })).getByRole("listitem")).toHaveTextContent("Sam Morgan");
  },
};

/** Everyone in the draw has left, with enough waiting for a court: they aren't too few, a manager has to give them the places. */
export const DrawnAndEveryoneLeft: Story = {
  args: { ins: [ALEX, ELLA, CHRIS], maybes: [], drawn: { places: 2, empty: 2, doublesCourts: 0, singlesCourts: 1 } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Everyone in the draw has left.")).toBeVisible();
    await expect(canvas.queryByText(/Not enough in/)).toBeNull();
    await expect(names(canvas, "Waiting")).toHaveLength(3);
  },
};

/** A week played with too few for a court: as it was, with no "yet" about it. */
export const PlayedTooFew: Story = {
  args: { ins: [ALEX, ELLA], maybes: [], cut: { playing: 0, doublesCourts: 0, singlesCourts: 0 }, over: true },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Not enough in for a court: four make one.")).toBeVisible();
    await expect(names(canvas, "Waiting")).toEqual(["1. Alex Morgan", "2. Ella Grant"]);
  },
};

export const PlayedEmpty: Story = {
  args: { ins: [], maybes: [], cut: { playing: 0, doublesCourts: 0, singlesCourts: 0 }, over: true },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Nobody's on the list.")).toBeVisible();
  },
};

/**
 * After someone left with nobody waiting: the draw keeps its eight places, so all seven In play, though the courts'
 * cut would fill one court and leave three waiting, and it says a place is empty.
 */
export const DrawnWithAnEmptyPlace: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  args: {
    courts: 2,
    ins: [JO, NIA, ALEX, CHRIS, ELLA, PAT, guest(8, "Robin Fairway")],
    drawn: { places: 8, empty: 1, doublesCourts: 2, singlesCourts: 0 },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { name: /Playing \(7\)/ })).toHaveTextContent(
      "in the draw, on 2 doubles courts, a place empty",
    );
    await expect(names(canvas, "Playing")).toHaveLength(7);
    await expect(canvas.queryByRole("list", { name: "Waiting" })).toBeNull();
  },
};

/** After someone left with others waiting: they wait still, though a place is empty, and it says who fills it. */
export const DrawnWithAnEmptyPlaceAndSomeoneWaiting: Story = {
  args: { ins: [JO, NIA, ALEX, ELLA, CHRIS], drawn: { places: 4, empty: 1, doublesCourts: 1, singlesCourts: 0 } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { name: /Playing \(3\)/ })).toHaveTextContent("a place empty");
    await expect(names(canvas, "Waiting")).toHaveLength(2);
    await expect(canvas.getByRole("heading", { name: /Waiting \(2\)/ })).toHaveTextContent("a manager fills any place that comes up");
  },
};

export const Empty: Story = {
  args: { ins: [], maybes: [] },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Nobody's in yet.")).toBeVisible();
  },
};
