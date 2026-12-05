import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, waitFor, within } from "storybook/test";
import { SocialBoard } from "./social-board";
import {
  CLUB_NIGHT_DRAW,
  CLUB_NIGHT_LIST,
  EMPTY_PLACE_DRAW,
  KEPT_ROUND_DRAW,
  CLUB_NIGHT_COURTS_DRAW,
  PLAYERS,
  drawOf,
  named,
} from "./social-story-data";

const meta = {
  title: "Socials/SocialBoard",
  component: SocialBoard,
  // Club Night's open week, drawn on its one court, as Alex sees it.
  args: { date: "2026-11-26", draw: CLUB_NIGHT_DRAW, yours: new Set([PLAYERS.alex.id]) },
  // On a card's surface, as the draw's card puts it.
  decorators: [
    (Story) => (
      <div className="rounded-md bg-surface p-4 shadow-card">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof SocialBoard>;
export default meta;
type Story = StoryObj<typeof meta>;
type Canvas = Parameters<NonNullable<Story["play"]>>[0]["canvas"];

/** The board's rows as a screen reader reads them: each row's name, then each cell's court, by its words. */
const rows = (canvas: Canvas) =>
  within(canvas.getByRole("table"))
    .getAllByRole("row")
    .slice(1)
    .map((row) =>
      [...row.querySelectorAll("th, td")]
        .map((cell) => (cell.tagName === "TH" ? cell.textContent : cell.querySelector(".sr-only")?.textContent)?.trim() ?? "")
        .join(" | "),
    );

/**
 * The board (#343, design 2): a table with a caption, a row per name by name, a column per round by its start, and
 * each cell the court. Alex's row is marked, in the ball's yellow and with a ball, and heard as Alex's.
 */
export const OneCourt: Story = {
  play: async ({ canvas }) => {
    const table = canvas.getByRole("table", { name: "The board: everyone's court, round by round" });
    await expect(
      within(table)
        .getAllByRole("columnheader")
        .map((header) => header.textContent),
    ).toEqual(["Name", "Round 1, 19:00", "Round 2, 19:30", "Round 3, 20:00", "Round 4, 20:30"]);
    await expect(
      within(table)
        .getAllByRole("rowheader")
        .map((header) => header.textContent),
    ).toEqual(["Alex Morgan (yours)", "Jo Bennett", "Nia Brooks", "Pat Visitor"]);
    await expect(rows(canvas)[1]).toBe("Jo Bennett | Court 3 | Court 3 | Court 3 | Court 3");
    await expect(canvas.getByText("Numbers are courts.")).toBeVisible();
    await expect(canvas.getByRole("region", { name: "The board: everyone's court, round by round" })).toHaveAttribute("tabindex", "0");
  },
};

/**
 * Club Night on its courts 3 and 4 (#352), the second for singles: a cell shows the court's number at the club, S for
 * singles, and is heard as "Court 4, singles"; the key under the board says what the numbers and S are.
 */
export const ClubCourtsAndSingles: Story = {
  args: { draw: CLUB_NIGHT_COURTS_DRAW, yours: new Set([PLAYERS.ella.id]) },
  play: async ({ canvas }) => {
    await expect(rows(canvas)).toEqual([
      "Alex Morgan | Court 3 | Court 3",
      "Chris Lee | Court 4, singles | Court 3",
      "Ella Grant (yours) | Court 4, singles | Court 4, singles",
      "Jo Bennett | Court 3 | Court 3",
      "Nia Brooks | Court 3 | Court 4, singles",
      "Pat Visitor | Court 3 | Court 3",
    ]);
    await expect(canvas.getByText("Numbers are courts. S is a singles court.")).toBeVisible();
  },
};

/** After someone left with nobody waiting (#16): the empty place is the last row, muted and in italics. */
export const AnEmptyPlace: Story = {
  args: { draw: EMPTY_PLACE_DRAW, yours: new Set([PLAYERS.ella.id]) },
  play: async ({ canvas }) => {
    const names = within(canvas.getByRole("table")).getAllByRole("rowheader");
    await expect(names).toHaveLength(8);
    await expect(names[7]).toHaveTextContent("Empty place");
    await expect(rows(canvas)[7]).toBe("Empty place | Court 4 | Court 4");
  },
};

/**
 * A round with a score keeps who played it (#16, PR 7): Pat, a guest, left after round 1, and Ella took Pat's place in
 * round 2. A row is a person, so Pat's has round 1 only, and Ella's round 2 only.
 */
export const AfterSomeoneLeft: Story = {
  args: { draw: KEPT_ROUND_DRAW, yours: new Set([PLAYERS.alex.id]) },
  play: async ({ canvas }) => {
    await expect(rows(canvas)).toEqual([
      "Alex Morgan (yours) | Court 1 | Court 1",
      "Ella Grant | Not playing | Court 1",
      "Jo Bennett | Court 1 | Court 1",
      "Nia Brooks | Court 1 | Court 1",
      "Pat Visitor | Court 1 | Not playing",
    ]);
  },
};

/**
 * A long night, eight rounds, with long names: the names wrap, and the board scrolls sideways on its own, so the page
 * doesn't, and it takes focus to scroll by keyboard. Scrolled to its last round, the names are where they were
 * (owner's review of #347).
 */
export const ManyRoundsAndLongNames: Story = {
  args: {
    draw: drawOf(
      [...CLUB_NIGHT_LIST.playing.slice(0, 3), named(9, { guest: "Bartholomew Featherstonehaugh-Cholmondeley" })],
      Array.from({ length: 8 }, (_, round) => [{ court: 1, side1: [4, round % 2 ? 2 : 3], side2: [1, round % 2 ? 3 : 2] }]),
    ),
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expect(within(canvas.getByRole("table")).getAllByRole("columnheader")).toHaveLength(9);
    await expect(canvas.getByRole("rowheader", { name: "Bartholomew Featherstonehaugh-Cholmondeley" })).toBeVisible();
    const page = canvasElement.ownerDocument.documentElement;
    await expect(page.scrollWidth).toBeLessThanOrEqual(page.clientWidth);

    const name = canvas.getByRole("rowheader", { name: "Bartholomew Featherstonehaugh-Cholmondeley" });
    const left = name.getBoundingClientRect().left;
    const region = canvas.getByRole("region", { name: /^The board/ });
    region.scrollLeft = region.scrollWidth;
    await waitFor(() => expect(region.scrollLeft).toBeGreaterThan(0));
    await expect(name.getBoundingClientRect().left).toBeCloseTo(left, 0);
    // Its names are raised over the rounds, but only within it, so they pass under the page's sticky header and its
    // tab bar, faded or not (#347 review).
    await expect(getComputedStyle(region).isolation).toBe("isolate");

    // Tabbed to, it shows its ring on its wrapper, where its fade can't clip it (#347 review).
    region.scrollLeft = 0;
    await waitFor(() => expect(getComputedStyle(region).maskImage).not.toBe("none"));
    await userEvent.tab();
    await expect(region).toHaveFocus();
    await expect(getComputedStyle(region.parentElement!).outlineStyle).toBe("solid");
  },
};
