import type { ReactNode } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked, waitFor, within } from "storybook/test";
import { WeekNotice, drawChangeNotices } from "@/app/(app)/manage/socials/[socialId]/weeks/[date]/notices";
import { queryOf } from "@/lib/__mocks__/landed";
import { apiCall, scriptApi, type ApiScript } from "@/lib/api/__mocks__/scripted";
import { SocialDrawCard } from "./social-draw-card";
import {
  CLUB_NIGHT_DRAW,
  CLUB_NIGHT_ID,
  EMPTY_PLACE_DRAW,
  EMPTY_PLACE_LIST,
  FRIDAY_ID,
  FRIDAY_WEEK,
  KEPT_ROUND_DRAW,
  KEPT_ROUND_LIST,
  CLUB_NIGHT_COURTS,
  CLUB_NIGHT_COURTS_DRAW,
  CLUB_NIGHT_COURTS_LIST,
  OUT_OF_DATE_COURTS,
  OUT_OF_DATE_DRAW,
  OUT_OF_DATE_LIST,
  PLAYERS,
  RIVER_DRAW,
  RIVER_LIST,
  RIVER_PLAYED_DRAW,
  RIVER_SCORED_DRAW,
  named,
  roundsIn,
  weekOf,
  yours,
} from "./social-story-data";

const meta = {
  title: "Socials/SocialDrawCard",
  component: SocialDrawCard,
  // Club Night's open week, drawn: one court, four rounds, Pat a guest. Ella and Chris aren't in the draw.
  args: { socialId: CLUB_NIGHT_ID, week: weekOf({ draw: CLUB_NIGHT_DRAW }), manage: true, ended: false },
} satisfies Meta<typeof SocialDrawCard>;
export default meta;
type Story = StoryObj<typeof meta>;
type Canvas = Parameters<NonNullable<Story["play"]>>[0]["canvas"];

/** One game's names, side by side: "Pat Visitor Guest & Alex Morgan v Jo Bennett & Nia Brooks". Its score's button isn't a side. */
function game(canvas: Canvas, round: number, court = 1): string {
  const courts = within(canvas.getByRole("list", { name: `Round ${round}'s courts` })).getAllByRole("listitem");
  const sides = [...courts[court - 1].querySelectorAll(":scope > div:not(.mt-2)")].map((side) =>
    [...side.children]
      .filter((child) => !child.classList.contains("sr-only"))
      .map((child) => (child.firstElementChild?.textContent ?? child.textContent ?? "").replace(/\s+/g, " ").trim())
      .join(" & "),
  );
  return sides.join(" v ");
}

/**
 * Where a court's card is in its round's row, and whether its two sides stand left and right of the "v" or one above
 * the other.
 */
function court(canvas: Canvas, round: number, n = 1): { row: DOMRect; card: DOMRect; abreast: boolean } {
  const list = canvas.getByRole("list", { name: `Round ${round}'s courts` });
  const card = within(list).getAllByRole("listitem")[n - 1];
  const [first, second] = [...card.querySelectorAll(":scope > div:not(.mt-2)")].map((side) => side.getBoundingClientRect());
  return { row: list.getBoundingClientRect(), card: card.getBoundingClientRect(), abreast: Math.abs(first.top - second.top) < 1 };
}

/** The week's open with no draw yet: its managers make it, from the top of the list. */
export const NoDrawYet: Story = {
  args: { week: weekOf() },
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByRole("heading", { name: "The draw" })).toBeVisible();
    await expect(canvas.getByText(/it draws who's playing, from the top/)).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Make the draw" }));
    await expect(canvas.getByRole("button", { name: "Making the draw…" })).toHaveAttribute("aria-busy", "true");
  },
};

/** Too few in for a court: nothing to draw yet, and the button says so by waiting. */
export const TooFewToDraw: Story = {
  args: { socialId: FRIDAY_ID, week: FRIDAY_WEEK },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("There aren't enough in for a court yet, so there's nothing to draw.")).toBeVisible();
    await expect(canvas.getByRole("button", { name: "Make the draw" })).toBeDisabled();
  },
};

/**
 * As members see it: Alex's night as cards, then the board of everyone's court each round, by name, the guest too,
 * and nothing to tap. Sam, a Maybe on the same login, has no night.
 */
export const ForMembers: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  args: {
    manage: false,
    week: weekOf({
      draw: CLUB_NIGHT_DRAW,
      yourPlayers: [{ ...yours(PLAYERS.alex, "In"), rounds: roundsIn(CLUB_NIGHT_DRAW, PLAYERS.alex.id) }, yours(PLAYERS.sam, "Maybe")],
    }),
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Full redraw · 4 rounds · 1 doubles court")).toBeVisible();
    await expect(within(canvas.getByRole("list", { name: "Alex Morgan's night" })).getAllByRole("listitem")).toHaveLength(4);
    await expect(canvas.queryByRole("heading", { name: "Sam Morgan's night" })).toBeNull();
    const board = canvas.getByRole("table", { name: /^The board/ });
    await expect(
      within(board)
        .getAllByRole("rowheader")
        .map((name) => name.textContent),
    ).toEqual(["Alex Morgan (yours)", "Jo Bennett", "Nia Brooks", "Pat Visitor"]);
    await expect(canvas.queryByRole("heading", { name: /^Round 1/ })).toBeNull();
    await expect(canvas.queryAllByRole("button")).toEqual([]);
    await expect(canvas.queryByText(/Tap two names/)).toBeNull();
  },
};

/** For a member who isn't in the draw: no night of their own, only the board. */
export const ForMembersNotInIt: Story = {
  args: { manage: false, week: weekOf({ draw: CLUB_NIGHT_DRAW, yourPlayers: [yours(PLAYERS.ella, "In", { singles: true })] }) },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("heading", { name: /night$/ })).toBeNull();
    await expect(canvas.getByRole("table", { name: /^The board/ })).toBeVisible();
  },
};

/** The river for members, round 1 drawn: one card, a board of one round, and how the rest of the night goes. */
export const RiverForMembers: Story = {
  args: {
    manage: false,
    socialId: FRIDAY_ID,
    week: {
      ...FRIDAY_WEEK,
      date: "2026-11-20",
      status: "Started",
      list: RIVER_LIST,
      draw: RIVER_DRAW,
      yourPlayers: [{ ...yours(PLAYERS.alex, "In"), rounds: roundsIn(RIVER_DRAW, PLAYERS.alex.id) }],
    },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("We draw round 1. Then winners go up a court, losers go down, and pairs split.")).toBeVisible();
    await expect(within(canvas.getByRole("list", { name: "Alex Morgan's night" })).getAllByRole("listitem")).toHaveLength(1);
    await expect(within(canvas.getByRole("table", { name: /^The board/ })).getAllByRole("columnheader")).toHaveLength(2);
  },
};

/**
 * Its managers swap two names in a round by tapping them: the first is picked, said aloud; one in another round picks
 * that one instead; the second in the same round swaps them, in that round only. It shows at once, and focus stays
 * where it was tapped.
 */
export const SwapInARound: Story = {
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByText(/Tap two names in a round to swap them, for that round only/)).toBeVisible();
    const jo1 = canvas.getByRole("button", { name: "Jo Bennett, round 1, Court 3" });
    await userEvent.click(jo1);
    await expect(jo1).toHaveAttribute("aria-pressed", "true");
    await expect(canvas.getByRole("status")).toHaveTextContent(
      "Jo Bennett picked, in round 1. Now tap who to swap with in round 1, or someone not in the draw.",
    );

    // A name in another round picks that one instead.
    await userEvent.click(canvas.getByRole("button", { name: "Pat Visitor Guest, round 2, Court 3" }));
    await expect(jo1).toHaveAttribute("aria-pressed", "false");
    await expect(canvas.getByRole("status")).toHaveTextContent("Pat Visitor picked, in round 2.");

    const jo2 = canvas.getByRole("button", { name: "Jo Bennett, round 2, Court 3" });
    await userEvent.click(jo2);
    await waitFor(() => expect(game(canvas, 2)).toBe("Jo Bennett & Nia Brooks v Pat Visitor Guest & Alex Morgan"));
    await expect(game(canvas, 1)).toBe("Pat Visitor Guest & Alex Morgan v Jo Bennett & Nia Brooks");
    await expect(canvas.getByRole("status")).toHaveTextContent("Done! Pat Visitor and Jo Bennett swapped, in round 2.");
    // The spot tapped keeps focus, with the name it has now.
    await expect(jo2).toHaveFocus();
    await expect(jo2).toHaveAccessibleName("Pat Visitor Guest, round 2, Court 3");
    await expect(canvas.queryAllByRole("button", { pressed: true })).toEqual([]);
  },
};

/**
 * While a name is picked: a bar pinned above the nav says what a second tap does, with Cancel, which unpicks it and
 * puts focus back on the name. The bar goes with the pick.
 */
export const PickedBar: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  play: async ({ canvas, userEvent }) => {
    const jo = canvas.getByRole("button", { name: "Jo Bennett, round 2, Court 3" });
    await userEvent.click(jo);
    const cancel = canvas.getByRole("button", { name: "Cancel" });
    await expect(cancel).toBeVisible();
    await expect(cancel).toHaveAccessibleDescription(
      "Jo Bennett picked, in round 2. Now tap who to swap with in round 2, or someone not in the draw.",
    );
    await expect(getComputedStyle(cancel.parentElement!.parentElement!).position).toBe("fixed");
    await userEvent.click(cancel);
    await expect(jo).toHaveAttribute("aria-pressed", "false");
    await expect(jo).toHaveFocus();
    await expect(canvas.queryByRole("button", { name: "Cancel" })).toBeNull();
    await expect(canvas.getByRole("status")).toHaveTextContent("Nothing picked.");
  },
};

/** Picked, then Escape on the bar's Cancel: the same as tapping it. */
export const PickedBarEscape: Story = {
  play: async ({ canvas, userEvent }) => {
    const ella = canvas.getByRole("button", { name: "Ella Grant, not in the draw" });
    await userEvent.click(ella);
    canvas.getByRole("button", { name: "Cancel" }).focus();
    await userEvent.keyboard("{Escape}");
    await expect(ella).toHaveAttribute("aria-pressed", "false");
    await expect(ella).toHaveFocus();
  },
};

/** By keyboard: Enter picks a name, Escape unpicks it, and Space on another in the round swaps them. */
export const SwapByKeyboard: Story = {
  play: async ({ canvas, userEvent }) => {
    const alex = canvas.getByRole("button", { name: "Alex Morgan, round 1, Court 3" });
    alex.focus();
    await userEvent.keyboard("{Enter}");
    await expect(alex).toHaveAttribute("aria-pressed", "true");
    await userEvent.keyboard("{Escape}");
    await expect(alex).toHaveAttribute("aria-pressed", "false");
    await expect(canvas.getByRole("status")).toHaveTextContent("Nothing picked.");

    await userEvent.keyboard("{Enter}");
    await userEvent.tab();
    await expect(canvas.getByRole("button", { name: "Jo Bennett, round 1, Court 3" })).toHaveFocus();
    await userEvent.keyboard(" ");
    await waitFor(() => expect(game(canvas, 1)).toBe("Pat Visitor Guest & Jo Bennett v Alex Morgan & Nia Brooks"));
    await expect(canvas.getByRole("status")).toHaveTextContent("Done! Alex Morgan and Jo Bennett swapped, in round 1.");
  },
};

/**
 * Someone not in the draw takes a place, for every round: tap them, then a name in the draw (either way round works).
 * Whoever held it takes their spot in the line.
 */
export const GiveAPlace: Story = {
  play: async ({ canvas, userEvent }) => {
    /** Those waiting for a place, as buttons. */
    const waiting = (): HTMLElement[] => within(canvas.getByRole("list", { name: "Not in the draw" })).getAllByRole("button");
    await expect(waiting().map((button) => button.getAttribute("aria-label"))).toEqual([
      "Ella Grant, not in the draw",
      "Chris Lee, not in the draw",
    ]);
    await userEvent.click(canvas.getByRole("button", { name: "Ella Grant, not in the draw" }));
    await expect(canvas.getByRole("status")).toHaveTextContent(
      "Ella Grant picked. Now tap a name in the draw, and Ella Grant takes that place in every round.",
    );
    await userEvent.click(canvas.getByRole("button", { name: "Nia Brooks, round 3, Court 3" }));
    await waitFor(() => expect(game(canvas, 1)).toBe("Pat Visitor Guest & Alex Morgan v Jo Bennett & Ella Grant"));
    await expect(game(canvas, 2)).toBe("Pat Visitor Guest & Ella Grant v Jo Bennett & Alex Morgan");
    await expect(waiting().map((button) => button.getAttribute("aria-label"))).toEqual([
      "Nia Brooks, not in the draw",
      "Chris Lee, not in the draw",
    ]);
    // Focus stays on the spot in the draw tapped, Ella's now.
    await expect(canvas.getByRole("button", { name: "Ella Grant, round 3, Court 3" })).toHaveFocus();
    await expect(canvas.getByRole("status")).toHaveTextContent("Done! Ella Grant takes Nia Brooks's place, in every round.");
  },
};

/**
 * After someone left with nobody waiting: their place is empty in every round, marked and said, for a manager to fill
 * once someone's in. They can still swap it, to another court say.
 */
export const EmptyPlace: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  args: { week: weekOf({ courts: CLUB_NIGHT_COURTS, endTime: "20:00:00", list: EMPTY_PLACE_LIST, draw: EMPTY_PLACE_DRAW }) },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Full redraw · 2 rounds · 2 doubles courts")).toBeVisible();
    await expect(
      canvas.getByText("A place is empty in every round: nobody's waiting to take it. Once someone's in, you can give it to them."),
    ).toBeVisible();
    await expect(canvas.getByRole("button", { name: "Empty place: nobody's waiting, round 1, Court 4" })).toBeVisible();
    await expect(game(canvas, 1, 2)).toBe("Alex Morgan & Empty place nobody's waiting v Chris Lee & Ella Grant");
    await expect(canvas.queryByRole("list", { name: "Not in the draw" })).toBeNull();
  },
};

/** Waiting, and not in the draw with the empty place. */
const NEXT_IN_LINE = named(49, { id: "49", name: "Kit Rowan" });

/**
 * After someone left with others waiting: nobody takes the place by themselves. A manager taps it, then who gets it,
 * and once it's filled nothing is empty.
 */
export const FillAnEmptyPlace: Story = {
  args: {
    week: weekOf({
      courts: CLUB_NIGHT_COURTS,
      endTime: "20:00:00",
      list: { ...EMPTY_PLACE_LIST, waiting: [...EMPTY_PLACE_LIST.waiting, NEXT_IN_LINE] },
      draw: EMPTY_PLACE_DRAW,
    }),
  },
  play: async ({ canvas, userEvent }) => {
    const next = NEXT_IN_LINE;
    await expect(canvas.getByText("A place is empty in every round. To fill it, tap it, then someone not in the draw.")).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Empty place: tap to fill, round 1, Court 4" }));
    await userEvent.click(canvas.getByRole("button", { name: `${next.name}, not in the draw` }));
    await waitFor(() => expect(canvas.getByRole("button", { name: `${next.name}, round 1, Court 4` })).toBeVisible());
    await expect(canvas.getByRole("status")).toHaveTextContent(`Done! ${next.name} takes the empty place, in every round.`);
  },
};

/** An empty place as members see it: a muted row of the board, with the same words above. */
export const EmptyPlaceForMembers: Story = {
  args: { ...EmptyPlace.args, manage: false },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("A place is empty in every round. Whoever runs this social fills it.")).toBeVisible();
    await expect(canvas.getByRole("rowheader", { name: "Empty place" })).toBeVisible();
    await expect(canvas.queryAllByRole("button")).toEqual([]);
  },
};

/**
 * The week changed under the draw: court 6 dropped from it, so its singles court has no court now. It says why, who
 * would wait if it's made again, and offers to, behind a sheet, since names swapped in it go back.
 */
export const OutOfDate: Story = {
  args: { week: weekOf({ courts: OUT_OF_DATE_COURTS, endTime: "20:00:00", list: OUT_OF_DATE_LIST, draw: OUT_OF_DATE_DRAW }) },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expect(canvas.getByText("Out of date")).toBeVisible();
    await expect(canvas.getByText("The draw's out of date")).toBeVisible();
    await expect(canvas.getByText("It's on 1 doubles court and a singles court, and the list fills 1 doubles court now.")).toBeVisible();
    await expect(canvas.getByText("Made again, Ella Grant and Chris Lee would wait.")).toBeVisible();
    await expect(canvas.getAllByText("No court now · singles")).toHaveLength(2);
    await expect(game(canvas, 1, 2)).toBe("Ella Grant v Chris Lee");
    await userEvent.click(canvas.getByRole("button", { name: "Make the draw again" }));
    const sheet = within(canvasElement.ownerDocument.body).getByRole("dialog", { name: "Make the draw again?" });
    await expect(sheet).toHaveTextContent("Any names you swapped in the draw go back.");
    await expect(within(sheet).getByRole("button", { name: "Make it again" })).toBeVisible();
  },
};

/**
 * Out of date on the night: it says why, and who'd move, but it can't be made again once the week's started, so it
 * says to swap names instead.
 */
export const OutOfDateUnderWay: Story = {
  args: { week: { ...OutOfDate.args!.week!, status: "Started" } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("The draw's out of date")).toBeVisible();
    await expect(canvas.getByText("It's under way, so it stays as it is: swap names to change it.")).toBeVisible();
    await expect(canvas.queryByRole("button", { name: "Make the draw again" })).toBeNull();
    await expect(canvas.getByRole("button", { name: "Ella Grant, round 1, No court now" })).toBeVisible();
  },
};

/** A week that's off, for its managers: its draw is kept for its coming back, as it is, with nothing to change. */
export const CancelledForManagers: Story = {
  args: { week: weekOf({ status: "Cancelled", draw: CLUB_NIGHT_DRAW }) },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("It's off, so its draw stays as it is, and comes back with the week.")).toBeVisible();
    await expect(canvas.queryAllByRole("button")).toEqual([]);
  },
};

/** Members see no draw on a week that's off: nobody plays. */
export const CancelledForMembers: Story = {
  args: { ...CancelledForManagers.args, manage: false },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector("section")).toBeNull();
  },
};

/** Taking the draw away, behind a sheet: for when too few are left to make it again. */
export const TakeAway: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Take the draw away" }));
    const sheet = within(canvasElement.ownerDocument.body).getByRole("dialog", { name: "Take the draw away?" });
    await expect(sheet).toHaveTextContent("The list stays as it is");
    await expect(within(sheet).getByRole("button", { name: "Take it away" })).toBeVisible();
  },
};

/**
 * The river under way, for Nia who runs it: round 1 only, by level, the rest from the scores. Names can still be
 * swapped on the night, but it can't be made again or taken away.
 */
export const RiverUnderWay: Story = {
  args: { socialId: FRIDAY_ID, week: { ...FRIDAY_WEEK, date: "2026-11-20", status: "Started", list: RIVER_LIST, draw: RIVER_DRAW } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Up and down the river, by level · round 1 of 6 · 1 doubles court")).toBeVisible();
    await expect(canvas.getByText("We draw round 1. Then winners go up a court, losers go down, and pairs split.")).toBeVisible();
    await expect(canvas.getByRole("heading", { name: "Round 1 · 10:00" })).toBeVisible();
    await expect(canvas.queryByRole("heading", { name: /Round 2/ })).toBeNull();
    await expect(game(canvas, 1)).toBe("Alex Morgan & Sam Morgan v Nia Brooks & Ella Grant");
    await expect(canvas.getByRole("button", { name: "Alex Morgan, round 1, Court 1" })).toBeVisible();
    await expect(canvas.queryByRole("button", { name: /Make the draw again|Take the draw away/ })).toBeNull();
  },
};

/**
 * Club Night on its courts 3 and 4: each court's heading, and each name's label for a screen reader, say the court by
 * its number at the club, the draw's court 1 being court 3, the first picked. Two courts share a phone's row, half
 * each, too narrow for their sides to stand abreast.
 */
export const ClubCourts: Story = {
  args: {
    week: weekOf({ courts: CLUB_NIGHT_COURTS, list: CLUB_NIGHT_COURTS_LIST, draw: CLUB_NIGHT_COURTS_DRAW }),
  },
  play: async ({ canvas }) => {
    await expect(canvas.getAllByText("Court 3")).toHaveLength(2);
    await expect(canvas.getAllByText("Court 4 · singles")).toHaveLength(2);
    await expect(canvas.getByRole("button", { name: "Ella Grant, round 1, Court 4" })).toBeVisible();
    const [three, four] = [court(canvas, 1, 1), court(canvas, 1, 2)];
    await expect(four.card.top).toBeCloseTo(three.card.top, 0);
    await expect(four.card.width).toBeCloseTo(three.card.width, 0);
    await expect(three.card.width * 2).toBeGreaterThan(three.row.width - 16);
    await expect(three.abreast).toBe(false);
    await expect(four.abreast).toBe(false);
  },
};

/** Friday Mornings under way, keeping scores, as its managers' page has it. */
const RIVER_SCORING_WEEK = {
  ...FRIDAY_WEEK,
  date: "2026-11-20",
  status: "Started" as const,
  list: RIVER_LIST,
  draw: RIVER_SCORED_DRAW,
};

/**
 * Scores in the river, for its managers: round 1's score is on its court's card, between the sides, and round 2 came
 * from it. Each card has a button of its own under the names, to put its score in or change it; it opens a sheet with
 * a box for each side's games, which says a river game can't end level. A game can be added too.
 */
export const ScoresForManagers: Story = {
  args: { socialId: FRIDAY_ID, week: RIVER_SCORING_WEEK },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expect(canvas.getByText("Up and down the river, by level · round 2 of 6 · 1 doubles court")).toBeVisible();
    await expect(canvas.getByText("Put each score in as the game ends: the next round comes once every court's in.")).toBeVisible();
    await expect(game(canvas, 1)).toBe("Alex Morgan & Sam Morgan v Nia Brooks & Ella Grant");
    await expect(within(canvas.getByRole("list", { name: "Round 1's courts" })).getByText("6–4")).toBeVisible();
    await expect(canvas.getByText("It has a score, so changes to the list leave it as it was played.")).toBeVisible();
    await expect(canvas.getByRole("button", { name: "Change, round 1, Court 1" })).toBeVisible();

    await userEvent.click(canvas.getByRole("button", { name: "Score, round 2, Court 1" }));
    const sheet = within(canvasElement.ownerDocument.body).getByRole("dialog", { name: "Round 2 · Court 1" });
    await expect(sheet).toHaveTextContent("A river game can't end level: settle it on court first.");
    await expect(within(sheet).getByRole("spinbutton", { name: "Alex Morgan and Ella Grant" })).toHaveValue(null);
    await expect(within(sheet).getByRole("spinbutton", { name: "Nia Brooks and Sam Morgan" })).toBeVisible();
    await expect(within(sheet).getByRole("button", { name: "Save the score" })).toBeVisible();
  },
};

/** Changing a score: the sheet starts from the score as it is. */
export const ChangeAScore: Story = {
  args: ScoresForManagers.args,
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Change, round 1, Court 1" }));
    const sheet = within(canvasElement.ownerDocument.body).getByRole("dialog", { name: "Round 1 · Court 1" });
    await expect(within(sheet).getByRole("spinbutton", { name: "Alex Morgan and Sam Morgan" })).toHaveValue(6);
    await expect(within(sheet).getByRole("spinbutton", { name: "Nia Brooks and Ella Grant" })).toHaveValue(4);
  },
};

/**
 * Scores in the river, for members: Alex's cards say how round 1 went, from Alex's side, and round 2's takes its
 * score; under the board, every game's score so far. Alex can add a game they played.
 */
export const ScoresForMembers: Story = {
  args: {
    manage: false,
    socialId: FRIDAY_ID,
    week: {
      ...RIVER_SCORING_WEEK,
      yourPlayers: [{ ...yours(PLAYERS.alex, "In"), rounds: roundsIn(RIVER_SCORED_DRAW, PLAYERS.alex.id) }],
    },
  },
  play: async ({ canvas }) => {
    const night = within(canvas.getByRole("list", { name: "Alex Morgan's night" }));
    await expect(night.getByText("Won 6–4")).toBeVisible();
    await expect(night.getByRole("button", { name: "Change the score, round 1, Court 1" })).toBeVisible();
    await expect(night.getByRole("button", { name: "Put the score in, round 2, Court 1" })).toBeVisible();
    const scores = within(canvas.getByRole("region", { name: "Scores" }));
    const first = within(scores.getByRole("table", { name: "Round 1, Court 1" }));
    await expect(first.getByRole("rowheader", { name: "Alex Morgan and Sam Morgan won" })).toBeVisible();
    await expect(first.getAllByRole("cell").map((cell) => cell.textContent)).toEqual(["6", "4"]);
    const second = within(scores.getByRole("table", { name: "Round 2, Court 1" }));
    await expect(second.getByRole("rowheader", { name: "Nia Brooks and Sam Morgan" })).toBeVisible();
    await expect(second.getAllByRole("cell").map((cell) => cell.textContent)).toEqual(["–no score yet", "–no score yet"]);
    await expect(canvas.getByRole("button", { name: "Add a game you played" })).toBeVisible();
  },
};

/**
 * A round with a score keeps who played it: Pat left after round 1, and Ella took Pat's place in the rounds still to
 * score. Its managers read that the list's changes leave it, and that a place given goes to every round without a
 * score.
 */
export const KeptRound: Story = {
  args: { week: weekOf({ status: "Started", keepScores: true, list: KEPT_ROUND_LIST, draw: KEPT_ROUND_DRAW }) },
  play: async ({ canvas }) => {
    await expect(game(canvas, 1)).toBe("Pat Visitor Guest & Alex Morgan v Jo Bennett & Nia Brooks");
    await expect(game(canvas, 2)).toBe("Ella Grant & Nia Brooks v Jo Bennett & Alex Morgan");
    await expect(canvas.getByText(/to give them that place, in every round without a score\./)).toBeVisible();
    await expect(canvas.getAllByText("It has a score, so changes to the list leave it as it was played.")).toHaveLength(1);
  },
};

/** Last week's river, for members: every round's score, from their side and for everyone. */
export const PlayedWithScores: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  args: {
    manage: false,
    socialId: FRIDAY_ID,
    week: {
      ...FRIDAY_WEEK,
      date: "2026-11-13",
      status: "Ended",
      list: RIVER_LIST,
      draw: RIVER_PLAYED_DRAW,
      yourPlayers: [{ ...yours(PLAYERS.alex, "In"), rounds: roundsIn(RIVER_PLAYED_DRAW, PLAYERS.alex.id) }],
    },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Up and down the river, by level · round 6 of 6 · 1 doubles court")).toBeVisible();
    const night = within(canvas.getByRole("list", { name: "Alex Morgan's night" }));
    await expect(night.getAllByText(/^(Won|Lost) \d–\d$/).map((line) => line.textContent)).toEqual([
      "Won 6–4",
      "Lost 3–6",
      "Won 6–2",
      "Won 6–3",
      "Lost 5–6",
      "Won 6–4",
    ]);
    await expect(within(canvas.getByRole("region", { name: "Scores" })).getAllByRole("listitem")).toHaveLength(6);
    await expect(canvas.queryAllByRole("button")).toEqual([]);
  },
};

/**
 * A week played, for its managers: the draw as it was, with nothing to change. Its one court takes the whole of each
 * round's row, its sides left and right of the "v".
 */
export const Played: Story = {
  args: { week: weekOf({ status: "Ended", draw: CLUB_NIGHT_DRAW }) },
  play: async ({ canvas }) => {
    await expect(game(canvas, 3)).toBe("Pat Visitor Guest & Alex Morgan v Jo Bennett & Nia Brooks");
    const only = court(canvas, 3);
    await expect(only.card.width).toBeCloseTo(only.row.width, 0);
    await expect(only.abreast).toBe(true);
    await expect(canvas.queryAllByRole("button")).toEqual([]);
  },
};

/*
 * The real `makeSocialDraw`, `removeSocialDraw`, `swapInSocialDraw` and `giveSocialDrawPlace` (ADR-0042), with the
 * API's reply scripted. They land on the week's page for its managers, so these render what it says above its cards.
 */
const PAGE = `/manage/socials/${CLUB_NIGHT_ID}/weeks/2026-11-26`;
const DRAW = "PUT /socials/{socialId}/sessions/{date}/draw";
const REMOVE = "DELETE /socials/{socialId}/sessions/{date}/draw";
const SWAP = "POST /socials/{socialId}/sessions/{date}/draw/rounds/{round}/swaps";
const GIVE = "PUT /socials/{socialId}/sessions/{date}/draw/places/{place}";
type Play = Parameters<NonNullable<Story["play"]>>[0];

/** Where the action landed, as the week's page reads the redirect's query. */
function Landed(): ReactNode {
  const landed = mocked(getRouter().push).mock.lastCall?.[0];
  return typeof landed === "string" ? (
    <div role="region" aria-label="Where it landed">
      <WeekNotice query={queryOf(landed)} ins={[]} />
    </div>
  ) : null;
}

/** The draw, with what's said where a write lands. */
const landing: Story["render"] = (args) => (
  <div className="flex flex-col gap-4">
    <Landed />
    <SocialDrawCard {...args} />
  </div>
);

/** Opens a sheet and presses its button. */
async function pressInSheet({ canvas, canvasElement, userEvent }: Play, opens: string, title: string, button: string): Promise<void> {
  await userEvent.click(canvas.getByRole("button", { name: opens }));
  const sheet = within(canvasElement.ownerDocument.body).getByRole("dialog", { name: title });
  await userEvent.click(within(sheet).getByRole("button", { name: button }));
}

type Press = (context: Play) => Promise<void>;
/** Makes the draw. */
const makeIt: Press = ({ canvas, userEvent }) => userEvent.click(canvas.getByRole("button", { name: "Make the draw" }));
/** Makes it again, past the sheet that asks. */
const makeItAgain: Press = (context) => pressInSheet(context, "Make the draw again", "Make the draw again?", "Make it again");
/** Takes it away, past the sheet that asks. */
const takeItAway: Press = (context) => pressInSheet(context, "Take the draw away", "Take the draw away?", "Take it away");

/** Done: the whole app refreshes, and the week's page says so. */
const drawDone = (args: Story["args"], press: Press, script: ApiScript, notice: string, says: RegExp): Story => ({
  args,
  render: landing,
  beforeEach: () => scriptApi(script),
  play: async (context) => {
    await press(context);
    await expect(await context.canvas.findByRole("region", { name: "Where it landed" })).toHaveTextContent(says);
    await expect(redirect).toHaveBeenCalledWith(`${PAGE}?notice=${notice}`);
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  },
});

export const Made = drawDone(
  NoDrawYet.args,
  makeIt,
  { [DRAW]: { status: 204 } },
  "draw.drawn",
  /^All set! The draw's made, and members can see their rounds now\.$/,
);

/** Made again, from its sheet: the same call, its own words. */
export const MadeAgain = drawDone(
  {},
  makeItAgain,
  { [DRAW]: { status: 204 } },
  "draw.redrawn",
  /^All set! The draw's made again, from the list as it is now\.$/,
);

export const TakenAway = drawDone(
  {},
  takeItAway,
  { [REMOVE]: { status: 204 } },
  "draw-removal.undrawn",
  /^Done! The draw's gone\. The list stays as it is\.$/,
);

/** Refused: back to the week's page, unrefreshed, saying why. */
const drawRefused = (args: Story["args"], press: Press, script: ApiScript, notice: string, says: RegExp): Story => ({
  args,
  render: landing,
  beforeEach: () => scriptApi(script),
  play: async (context) => {
    await press(context);
    await expect(await context.canvas.findByRole("alert")).toHaveTextContent(says);
    await expect(redirect).toHaveBeenCalledWith(`${PAGE}?notice=${notice}`);
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
});

/** The week started meanwhile: no draw to make now, though names can still be swapped. */
export const MakeRefused = drawRefused(
  {},
  makeItAgain,
  { [DRAW]: { status: 409, body: { type: "session-started" } } },
  "draw.session-started",
  /^The draw wasn't madeThis week's social has started, so the draw can't be made again\. You can still swap names\.$/,
);

/** Refused by a type the page has no words for: things moved. */
export const MakeChanged = drawRefused(
  NoDrawYet.args,
  makeIt,
  { [DRAW]: { status: 409, body: { type: "something-new" } } },
  "draw.changed",
  /^The draw wasn't madeThings moved while you were looking at the draw\. Have a look and try again\.$/,
);

/** The same type means a different thing for taking it away, in a slot of its own. */
export const TakeAwayRefused = drawRefused(
  {},
  takeItAway,
  { [REMOVE]: { status: 409, body: { type: "session-started" } } },
  "draw-removal.session-started",
  /^The draw wasn't taken awayThis week's social has started, so its draw stays\. You can still swap names\.$/,
);

/** Taking it away refused by a type the page has no words for. */
export const TakeAwayChanged = drawRefused(
  {},
  takeItAway,
  { [REMOVE]: { status: 409, body: { type: "something-new" } } },
  "draw-removal.changed",
  /^The draw wasn't taken awayThings moved while you were looking at the draw\. Have a look and try again\.$/,
);

/** Swaps two places in round 2, by tapping one and then the other. */
const swapPatAndJo: Press = async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Pat Visitor Guest, round 2, Court 3" }));
  await userEvent.click(canvas.getByRole("button", { name: "Jo Bennett, round 2, Court 3" }));
};

/** Gives someone waiting another's place, by tapping one and then the other. */
const giveEllaNiasPlace: Press = async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Ella Grant, not in the draw" }));
  await userEvent.click(canvas.getByRole("button", { name: "Nia Brooks, round 3, Court 3" }));
};

/** Swapped: the app refreshes where it is, dropping any message from before, and the line keeps what was done. */
export const Swapped: Story = {
  beforeEach: () => scriptApi({ [SWAP]: { status: 204 } }),
  play: async (context) => {
    await swapPatAndJo(context);
    await waitFor(() => expect(getRouter().replace).toHaveBeenCalledWith(window.location.pathname, { scroll: false }));
    await expect(context.canvas.getByRole("status")).toHaveTextContent("Done! Pat Visitor and Jo Bennett swapped, in round 2.");
    await expect(apiCall).toHaveBeenCalledWith("POST", "/socials/{socialId}/sessions/{date}/draw/rounds/{round}/swaps", {
      params: { path: { socialId: CLUB_NIGHT_ID, date: "2026-11-26", round: 2 } },
      body: { first: 4, second: 1 },
    });
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
    await expect(redirect).not.toHaveBeenCalled();
  },
};

/**
 * Refused: it didn't happen, so the names go back, the line takes back its "Done!", and the draw goes to the week's
 * page, refreshed with the draw as it is now, which says why.
 */
const changeRefused = (press: Press, script: ApiScript, notice: string, description: string): Story => ({
  beforeEach: () => scriptApi(script),
  play: async (context) => {
    const { canvas } = context;
    /** Who plays whom in each of the four rounds. */
    const names = (): string[] => [1, 2, 3, 4].map((round) => game(canvas, round));
    const before = names();
    await press(context);
    const landed = `${PAGE}?notice=draw-change.${notice}`;
    await waitFor(() => expect(getRouter().replace).toHaveBeenCalledWith(landed));
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
    await expect(redirect).not.toHaveBeenCalled();
    await waitFor(() => expect(canvas.getByRole("status")).toBeEmptyDOMElement());
    await waitFor(() => expect(names()).toEqual(before));
    await expect(drawChangeNotices.read(queryOf(landed))?.words).toEqual({ title: "That didn't save", description });
  },
});

/** A swap too late: the week's been played. */
export const SwapRefused = changeRefused(
  swapPatAndJo,
  { [SWAP]: { status: 409, body: { type: "session-ended" } } },
  "session-ended",
  "This week's been played, so its draw stays as it was.",
);

/** A round the draw no longer has (a 404: made again under the page): things moved. */
export const SwapChanged = changeRefused(
  swapPatAndJo,
  { [SWAP]: { status: 404 } },
  "changed",
  "Things moved while you were looking at the draw. Have a look and try again.",
);

/** The session gone since the page loaded (a 401): the names go back, and the draw goes to sign in. */
export const SwapSignedOut: Story = {
  beforeEach: () => scriptApi({ [SWAP]: { status: 401 } }),
  play: async (context) => {
    const { canvas } = context;
    const before = game(canvas, 2);
    await swapPatAndJo(context);
    await waitFor(() => expect(getRouter().replace).toHaveBeenCalledWith("/login"));
    await expect(revalidatePath).not.toHaveBeenCalled();
    await waitFor(() => expect(canvas.getByRole("status")).toBeEmptyDOMElement());
    await waitFor(() => expect(game(canvas, 2)).toEqual(before));
  },
};

/** A place for someone who isn't waiting any more. */
export const GiveRefused = changeRefused(
  giveEllaNiasPlace,
  { [GIVE]: { status: 409, body: { type: "not-waiting" } } },
  "not-waiting",
  "They aren't waiting any more: things moved while you were looking. Have a look and try again.",
);
