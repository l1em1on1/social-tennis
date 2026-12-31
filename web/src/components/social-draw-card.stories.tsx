import { pickWords } from "@/words/controls";
import { socialCourtWords } from "@/words/social-courts";
import { addGameWords, socialScoreWords } from "@/words/social-scores";
import { socialWeekWords } from "@/words/social-week";
import { courtName } from "@/words/courts";
import { formatWords } from "@/words/social-options";
import type { ReactNode } from "react";
import { socialDrawWords, drawTapWords, emptyPlaces, drawFillWords } from "@/words/social-draw";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked, waitFor, within } from "storybook/test";
import { drawChangeNotices, drawNotices, drawRemovalNotices } from "@/words/social-week-notices";
import { WeekNotice } from "@/app/(app)/manage/socials/[socialId]/weeks/[date]/notices";
import { queryOf, refusalText } from "@/lib/__mocks__/landed";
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

function game(canvas: Canvas, round: number, court = 1): string {
  const courts = within(canvas.getByRole("list", { name: socialDrawWords.courts(round) })).getAllByRole("listitem");
  const sides = [...courts[court - 1].querySelectorAll(":scope > div:not(.mt-2)")].map((side) =>
    [...side.children]
      .filter((child) => !child.classList.contains("sr-only"))
      .map((child) => (child.firstElementChild?.textContent ?? child.textContent ?? "").replace(/\s+/g, " ").trim())
      .join(" & "),
  );
  return sides.join(" v ");
}

function court(canvas: Canvas, round: number, n = 1): { row: DOMRect; card: DOMRect; abreast: boolean } {
  const list = canvas.getByRole("list", { name: socialDrawWords.courts(round) });
  const card = within(list).getAllByRole("listitem")[n - 1];
  const [first, second] = [...card.querySelectorAll(":scope > div:not(.mt-2)")].map((side) => side.getBoundingClientRect());
  return { row: list.getBoundingClientRect(), card: card.getBoundingClientRect(), abreast: Math.abs(first.top - second.top) < 1 };
}

export const NoDrawYet: Story = {
  args: { week: weekOf() },
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByRole("heading", { name: socialDrawWords.title })).toBeVisible();
    await expect(canvas.getByText(/it draws who's playing, from the top/)).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: socialDrawWords.make }));
    await expect(canvas.getByRole("button", { name: socialDrawWords.making })).toHaveAttribute("aria-busy", "true");
  },
};

export const TooFewToDraw: Story = {
  args: { socialId: FRIDAY_ID, week: FRIDAY_WEEK },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(socialDrawWords.tooFew)).toBeVisible();
    await expect(canvas.getByRole("button", { name: socialDrawWords.make })).toBeDisabled();
  },
};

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
    const board = canvas.getByRole("table", { name: socialDrawWords.caption });
    await expect(
      within(board)
        .getAllByRole("rowheader")
        .map((name) => name.textContent),
    ).toEqual(["Alex Morgan (yours)", "Jo Bennett", "Nia Brooks", "Pat Visitor"]);
    await expect(within(canvas.getByRole("region", { name: socialScoreWords.fullDraw })).getAllByRole("list")).toHaveLength(4);
    await expect(canvas.queryAllByRole("button")).toEqual([]);
    await expect(canvas.queryByText(/Tap two names/)).toBeNull();
  },
};

export const ForMembersNotInIt: Story = {
  args: { manage: false, week: weekOf({ draw: CLUB_NIGHT_DRAW, yourPlayers: [yours(PLAYERS.ella, "In", { singles: true })] }) },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("heading", { name: /night$/ })).toBeNull();
    await expect(canvas.getByRole("table", { name: socialDrawWords.caption })).toBeVisible();
  },
};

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
    await expect(canvas.getByText(formatWords.UpAndDownTheRiver.rule)).toBeVisible();
    await expect(within(canvas.getByRole("list", { name: "Alex Morgan's night" })).getAllByRole("listitem")).toHaveLength(1);
    await expect(within(canvas.getByRole("table", { name: socialDrawWords.caption })).getAllByRole("columnheader")).toHaveLength(2);
    await expect(within(canvas.getByRole("region", { name: socialScoreWords.fullDraw })).getByRole("list")).toHaveAccessibleName(
      socialDrawWords.courts(1),
    );
  },
};

export const SwapInARound: Story = {
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByText(/Tap two names in a round to swap them, for that round only/)).toBeVisible();
    const jo1 = canvas.getByRole("button", { name: "Jo Bennett, round 1, Court 3" });
    await userEvent.click(jo1);
    await expect(jo1).toHaveAttribute("aria-pressed", "true");
    await expect(canvas.getByRole("status")).toHaveTextContent(
      drawTapWords(false).placePicked({ name: "Jo Bennett", round: 1, someoneWaiting: true }),
    );

    // A name in another round picks that one instead.
    await userEvent.click(canvas.getByRole("button", { name: "Pat Visitor Guest, round 2, Court 3" }));
    await expect(jo1).toHaveAttribute("aria-pressed", "false");
    await expect(canvas.getByRole("status")).toHaveTextContent("Pat Visitor picked, in round 2.");

    const jo2 = canvas.getByRole("button", { name: "Jo Bennett, round 2, Court 3" });
    await userEvent.click(jo2);
    await waitFor(() => expect(game(canvas, 2)).toBe("Jo Bennett & Nia Brooks v Pat Visitor Guest & Alex Morgan"));
    await expect(game(canvas, 1)).toBe("Pat Visitor Guest & Alex Morgan v Jo Bennett & Nia Brooks");
    await expect(canvas.getByRole("status")).toHaveTextContent(
      drawTapWords(false).swapped({ first: "Pat Visitor", second: "Jo Bennett", round: 2 }),
    );
    // The spot tapped keeps focus, with the name it has now.
    await expect(jo2).toHaveFocus();
    await expect(jo2).toHaveAccessibleName("Pat Visitor Guest, round 2, Court 3");
    await expect(canvas.queryAllByRole("button", { pressed: true })).toEqual([]);
  },
};

export const PickedBar: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  play: async ({ canvas, userEvent }) => {
    const jo = canvas.getByRole("button", { name: "Jo Bennett, round 2, Court 3" });
    await userEvent.click(jo);
    const cancel = canvas.getByRole("button", { name: pickWords.cancel });
    await expect(cancel).toBeVisible();
    await expect(cancel).toHaveAccessibleDescription(
      drawTapWords(false).placePicked({ name: "Jo Bennett", round: 2, someoneWaiting: true }),
    );
    await expect(getComputedStyle(cancel.parentElement!.parentElement!).position).toBe("fixed");
    await userEvent.click(cancel);
    await expect(jo).toHaveAttribute("aria-pressed", "false");
    await expect(jo).toHaveFocus();
    await expect(canvas.queryByRole("button", { name: pickWords.cancel })).toBeNull();
    await expect(canvas.getByRole("status")).toHaveTextContent(pickWords.nothing);
  },
};

export const PickedBarEscape: Story = {
  play: async ({ canvas, userEvent }) => {
    const ella = canvas.getByRole("button", { name: socialDrawWords.waitingName("Ella Grant") });
    await userEvent.click(ella);
    canvas.getByRole("button", { name: pickWords.cancel }).focus();
    await userEvent.keyboard("{Escape}");
    await expect(ella).toHaveAttribute("aria-pressed", "false");
    await expect(ella).toHaveFocus();
  },
};

export const SwapByKeyboard: Story = {
  play: async ({ canvas, userEvent }) => {
    const alex = canvas.getByRole("button", { name: "Alex Morgan, round 1, Court 3" });
    alex.focus();
    await userEvent.keyboard("{Enter}");
    await expect(alex).toHaveAttribute("aria-pressed", "true");
    await userEvent.keyboard("{Escape}");
    await expect(alex).toHaveAttribute("aria-pressed", "false");
    await expect(canvas.getByRole("status")).toHaveTextContent(pickWords.nothing);

    await userEvent.keyboard("{Enter}");
    await userEvent.tab();
    await expect(canvas.getByRole("button", { name: "Jo Bennett, round 1, Court 3" })).toHaveFocus();
    await userEvent.keyboard(" ");
    await waitFor(() => expect(game(canvas, 1)).toBe("Pat Visitor Guest & Jo Bennett v Alex Morgan & Nia Brooks"));
    await expect(canvas.getByRole("status")).toHaveTextContent(
      drawTapWords(false).swapped({ first: "Alex Morgan", second: "Jo Bennett", round: 1 }),
    );
  },
};

export const GiveAPlace: Story = {
  play: async ({ canvas, userEvent }) => {
    const waiting = (): HTMLElement[] => within(canvas.getByRole("list", { name: socialDrawWords.waiting })).getAllByRole("button");
    await expect(waiting().map((button) => button.getAttribute("aria-label"))).toEqual([
      socialDrawWords.waitingName("Ella Grant"),
      socialDrawWords.waitingName("Chris Lee"),
    ]);
    await userEvent.click(canvas.getByRole("button", { name: socialDrawWords.waitingName("Ella Grant") }));
    await expect(canvas.getByRole("status")).toHaveTextContent(drawTapWords(false).waitingPicked("Ella Grant"));
    await userEvent.click(canvas.getByRole("button", { name: "Nia Brooks, round 3, Court 3" }));
    await waitFor(() => expect(game(canvas, 1)).toBe("Pat Visitor Guest & Alex Morgan v Jo Bennett & Ella Grant"));
    await expect(game(canvas, 2)).toBe("Pat Visitor Guest & Ella Grant v Jo Bennett & Alex Morgan");
    await expect(waiting().map((button) => button.getAttribute("aria-label"))).toEqual([
      socialDrawWords.waitingName("Nia Brooks"),
      socialDrawWords.waitingName("Chris Lee"),
    ]);
    // Focus stays on the spot in the draw tapped, Ella's now.
    await expect(canvas.getByRole("button", { name: "Ella Grant, round 3, Court 3" })).toHaveFocus();
    await expect(canvas.getByRole("status")).toHaveTextContent(drawTapWords(false).gives({ player: "Ella Grant", holder: "Nia Brooks" }));
  },
};

export const EmptyPlace: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  args: { week: weekOf({ courts: CLUB_NIGHT_COURTS, endTime: "20:00:00", list: EMPTY_PLACE_LIST, draw: EMPTY_PLACE_DRAW }) },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Full redraw · 2 rounds · 2 doubles courts")).toBeVisible();
    await expect(canvas.getByText(emptyPlaces({ empty: 1, reader: "manager", someoneWaiting: false }))).toBeVisible();
    await expect(
      canvas.getByRole("button", {
        name: socialDrawWords.place({ name: socialDrawWords.emptyHint(drawFillWords.nobody), round: 1, court: courtName(4) }),
      }),
    ).toBeVisible();
    await expect(game(canvas, 1, 2)).toBe("Alex Morgan & Empty place nobody's waiting v Chris Lee & Ella Grant");
    await expect(canvas.queryByRole("list", { name: socialDrawWords.waiting })).toBeNull();
  },
};

const NEXT_IN_LINE = named(49, { id: "49", name: "Kit Rowan" });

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
    await expect(canvas.getByText(emptyPlaces({ empty: 1, reader: "manager", someoneWaiting: true }))).toBeVisible();
    await userEvent.click(
      canvas.getByRole("button", {
        name: socialDrawWords.place({ name: socialDrawWords.emptyHint(drawFillWords.tap), round: 1, court: courtName(4) }),
      }),
    );
    await userEvent.click(canvas.getByRole("button", { name: socialDrawWords.waitingName(next.name) }));
    await waitFor(() => expect(canvas.getByRole("button", { name: `${next.name}, round 1, Court 4` })).toBeVisible());
    await expect(canvas.getByRole("status")).toHaveTextContent(drawTapWords(false).gives({ player: next.name, holder: null }));
  },
};

export const EmptyPlaceForMembers: Story = {
  args: { ...EmptyPlace.args, manage: false },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(emptyPlaces({ empty: 1, reader: "member", someoneWaiting: false }))).toBeVisible();
    await expect(canvas.getByRole("rowheader", { name: socialDrawWords.empty })).toBeVisible();
    await expect(canvas.queryAllByRole("button")).toEqual([]);
  },
};

export const OutOfDate: Story = {
  args: { week: weekOf({ courts: OUT_OF_DATE_COURTS, endTime: "20:00:00", list: OUT_OF_DATE_LIST, draw: OUT_OF_DATE_DRAW }) },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expect(canvas.getByText(socialDrawWords.stale)).toBeVisible();
    await expect(canvas.getByText(socialDrawWords.staleTitle)).toBeVisible();
    await expect(canvas.getByText("It's on 1 doubles court and a singles court, and the list fills 1 doubles court now.")).toBeVisible();
    await expect(canvas.getByText("Made again, Ella Grant and Chris Lee would wait.")).toBeVisible();
    await expect(canvas.getAllByText("No court now · singles")).toHaveLength(2);
    await expect(game(canvas, 1, 2)).toBe("Ella Grant v Chris Lee");
    await userEvent.click(canvas.getByRole("button", { name: socialDrawWords.remake }));
    const sheet = within(canvasElement.ownerDocument.body).getByRole("dialog", { name: socialDrawWords.remakeTitle });
    await expect(sheet).toHaveTextContent(socialDrawWords.restart);
    await expect(within(sheet).getByRole("button", { name: socialDrawWords.confirmRemake })).toBeVisible();
  },
};

export const OutOfDateUnderWay: Story = {
  args: { week: { ...OutOfDate.args!.week!, status: "Started" } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(socialDrawWords.staleTitle)).toBeVisible();
    await expect(canvas.getByText(socialDrawWords.underway)).toBeVisible();
    await expect(canvas.queryByRole("button", { name: socialDrawWords.remake })).toBeNull();
    await expect(
      canvas.getByRole("button", { name: socialDrawWords.place({ name: "Ella Grant", round: 1, court: socialCourtWords.gone }) }),
    ).toBeVisible();
  },
};

export const CancelledForManagers: Story = {
  args: { week: weekOf({ status: "Cancelled", draw: CLUB_NIGHT_DRAW }) },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(socialDrawWords.off)).toBeVisible();
    await expect(canvas.queryAllByRole("button")).toEqual([]);
  },
};

export const CancelledForMembers: Story = {
  args: { ...CancelledForManagers.args, manage: false },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector("section")).toBeNull();
  },
};

export const TakeAway: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: socialDrawWords.remove }));
    const sheet = within(canvasElement.ownerDocument.body).getByRole("dialog", { name: socialDrawWords.removeTitle });
    await expect(sheet).toHaveTextContent("The list stays as it is");
    await expect(within(sheet).getByRole("button", { name: socialDrawWords.confirmRemove })).toBeVisible();
  },
};

export const RiverUnderWay: Story = {
  args: { socialId: FRIDAY_ID, week: { ...FRIDAY_WEEK, date: "2026-11-20", status: "Started", list: RIVER_LIST, draw: RIVER_DRAW } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Up and down the river, by level · round 1 of 6 · 1 doubles court")).toBeVisible();
    await expect(canvas.getByText(formatWords.UpAndDownTheRiver.rule)).toBeVisible();
    await expect(canvas.getByRole("heading", { name: "Round 1 · 10:00" })).toBeVisible();
    await expect(canvas.queryByRole("heading", { name: /Round 2/ })).toBeNull();
    await expect(game(canvas, 1)).toBe("Alex Morgan & Sam Morgan v Nia Brooks & Ella Grant");
    await expect(canvas.getByRole("button", { name: "Alex Morgan, round 1, Court 1" })).toBeVisible();
    await expect(canvas.queryByRole("button", { name: socialDrawWords.remake })).toBeNull();
    await expect(canvas.queryByRole("button", { name: socialDrawWords.remove })).toBeNull();
  },
};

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

const RIVER_SCORING_WEEK = {
  ...FRIDAY_WEEK,
  date: "2026-11-20",
  status: "Started" as const,
  list: RIVER_LIST,
  draw: RIVER_SCORED_DRAW,
};

export const ScoresForManagers: Story = {
  args: { socialId: FRIDAY_ID, week: RIVER_SCORING_WEEK },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expect(canvas.getByText("Up and down the river, by level · round 2 of 6 · 1 doubles court")).toBeVisible();
    await expect(canvas.getByText(socialScoreWords.river)).toBeVisible();
    await expect(game(canvas, 1)).toBe("Alex Morgan & Sam Morgan v Nia Brooks & Ella Grant");
    await expect(within(canvas.getByRole("list", { name: socialDrawWords.courts(1) })).getByText("6–4")).toBeVisible();
    await expect(canvas.getByText(socialDrawWords.scored)).toBeVisible();
    await expect(canvas.getByRole("button", { name: "Change, round 1, Court 1" })).toBeVisible();

    await userEvent.click(canvas.getByRole("button", { name: "Score, round 2, Court 1" }));
    const sheet = within(canvasElement.ownerDocument.body).getByRole("dialog", {
      name: socialScoreWords.title({ round: 2, court: courtName(1) }),
    });
    await expect(sheet).toHaveTextContent(socialScoreWords.howManyRiver);
    await expect(within(sheet).getByRole("spinbutton", { name: "Alex Morgan and Ella Grant" })).toHaveValue(null);
    await expect(within(sheet).getByRole("spinbutton", { name: "Nia Brooks and Sam Morgan" })).toBeVisible();
    await expect(within(sheet).getByRole("button", { name: socialScoreWords.save })).toBeVisible();
  },
};

export const ChangeAScore: Story = {
  args: ScoresForManagers.args,
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Change, round 1, Court 1" }));
    const sheet = within(canvasElement.ownerDocument.body).getByRole("dialog", {
      name: socialScoreWords.title({ round: 1, court: courtName(1) }),
    });
    await expect(within(sheet).getByRole("spinbutton", { name: "Alex Morgan and Sam Morgan" })).toHaveValue(6);
    await expect(within(sheet).getByRole("spinbutton", { name: "Nia Brooks and Ella Grant" })).toHaveValue(4);
  },
};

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
    await expect(
      night.getByRole("button", {
        name: socialScoreWords.buttonLabel({ button: socialScoreWords.change.full, round: 1, court: courtName(1) }),
      }),
    ).toBeVisible();
    await expect(
      night.getByRole("button", {
        name: socialScoreWords.buttonLabel({ button: socialScoreWords.add.full, round: 2, court: courtName(1) }),
      }),
    ).toBeVisible();
    const scores = within(canvas.getByRole("region", { name: socialWeekWords.scores }));
    await expect(scores.queryAllByRole("button")).toEqual([]);
    await expect(scores.getByRole("list", { name: socialDrawWords.courts(1) })).toHaveTextContent("6–4");
    await expect(game(canvas, 2)).toBe("Alex Morgan & Ella Grant v Nia Brooks & Sam Morgan");
    await expect(canvas.getByRole("button", { name: addGameWords.triggerMember })).toBeVisible();
  },
};

export const KeptRound: Story = {
  args: { week: weekOf({ status: "Started", keepScores: true, list: KEPT_ROUND_LIST, draw: KEPT_ROUND_DRAW }) },
  play: async ({ canvas }) => {
    await expect(game(canvas, 1)).toBe("Pat Visitor Guest & Alex Morgan v Jo Bennett & Nia Brooks");
    await expect(game(canvas, 2)).toBe("Ella Grant & Nia Brooks v Jo Bennett & Alex Morgan");
    await expect(canvas.getByText(/to give them that place, in every round without a score\./)).toBeVisible();
    await expect(canvas.getAllByText(socialDrawWords.scored)).toHaveLength(1);
  },
};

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
    await expect(within(canvas.getByRole("region", { name: socialWeekWords.scores })).getAllByRole("listitem")).toHaveLength(6);
    await expect(canvas.queryAllByRole("button")).toEqual([]);
  },
};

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

const PAGE = `/manage/socials/${CLUB_NIGHT_ID}/weeks/2026-11-26`;
const DRAW = "PUT /socials/{socialId}/sessions/{date}/draw";
const REMOVE = "DELETE /socials/{socialId}/sessions/{date}/draw";
const SWAP = "POST /socials/{socialId}/sessions/{date}/draw/rounds/{round}/swaps";
const GIVE = "PUT /socials/{socialId}/sessions/{date}/draw/places/{place}";
type Play = Parameters<NonNullable<Story["play"]>>[0];

function Landed(): ReactNode {
  const landed = mocked(getRouter().push).mock.lastCall?.[0];
  return typeof landed === "string" ? (
    <div role="region" aria-label="Where it landed">
      <WeekNotice query={queryOf(landed)} ins={[]} />
    </div>
  ) : null;
}

const landing: Story["render"] = (args) => (
  <div className="flex flex-col gap-4">
    <Landed />
    <SocialDrawCard {...args} />
  </div>
);

async function pressInSheet({ canvas, canvasElement, userEvent }: Play, opens: string, title: string, button: string): Promise<void> {
  await userEvent.click(canvas.getByRole("button", { name: opens }));
  const sheet = within(canvasElement.ownerDocument.body).getByRole("dialog", { name: title });
  await userEvent.click(within(sheet).getByRole("button", { name: button }));
}

type Press = (context: Play) => Promise<void>;
const makeIt: Press = ({ canvas, userEvent }) => userEvent.click(canvas.getByRole("button", { name: socialDrawWords.make }));
const makeItAgain: Press = (context) =>
  pressInSheet(context, socialDrawWords.remake, socialDrawWords.remakeTitle, socialDrawWords.confirmRemake);
const takeItAway: Press = (context) =>
  pressInSheet(context, socialDrawWords.remove, socialDrawWords.removeTitle, socialDrawWords.confirmRemove);

const drawDone = (args: Story["args"], press: Press, script: ApiScript, notice: string, says: string): Story => ({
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

export const Made = drawDone(NoDrawYet.args, makeIt, { [DRAW]: { status: 204 } }, "draw.drawn", drawNotices.words.done.drawn);

export const MadeAgain = drawDone({}, makeItAgain, { [DRAW]: { status: 204 } }, "draw.redrawn", drawNotices.words.done.redrawn);

export const TakenAway = drawDone(
  {},
  takeItAway,
  { [REMOVE]: { status: 204 } },
  "draw-removal.undrawn",
  drawRemovalNotices.words.done.undrawn,
);

const drawRefused = (args: Story["args"], press: Press, script: ApiScript, notice: string, says: string): Story => ({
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

export const MakeRefused = drawRefused(
  {},
  makeItAgain,
  { [DRAW]: { status: 409, body: { type: "session-started" } } },
  "draw.session-started",
  refusalText(drawNotices.words.refused["session-started"]),
);

export const MakeChanged = drawRefused(
  NoDrawYet.args,
  makeIt,
  { [DRAW]: { status: 409, body: { type: "something-new" } } },
  "draw.changed",
  refusalText(drawNotices.words.refused.changed),
);

export const TakeAwayRefused = drawRefused(
  {},
  takeItAway,
  { [REMOVE]: { status: 409, body: { type: "session-started" } } },
  "draw-removal.session-started",
  refusalText(drawRemovalNotices.words.refused["session-started"]),
);

export const TakeAwayChanged = drawRefused(
  {},
  takeItAway,
  { [REMOVE]: { status: 409, body: { type: "something-new" } } },
  "draw-removal.changed",
  refusalText(drawRemovalNotices.words.refused.changed),
);

const swapPatAndJo: Press = async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Pat Visitor Guest, round 2, Court 3" }));
  await userEvent.click(canvas.getByRole("button", { name: "Jo Bennett, round 2, Court 3" }));
};

const giveEllaNiasPlace: Press = async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: socialDrawWords.waitingName("Ella Grant") }));
  await userEvent.click(canvas.getByRole("button", { name: "Nia Brooks, round 3, Court 3" }));
};

export const Swapped: Story = {
  beforeEach: () => scriptApi({ [SWAP]: { status: 204 } }),
  play: async (context) => {
    await swapPatAndJo(context);
    await waitFor(() => expect(getRouter().replace).toHaveBeenCalledWith(window.location.pathname, { scroll: false }));
    await expect(context.canvas.getByRole("status")).toHaveTextContent(
      drawTapWords(false).swapped({ first: "Pat Visitor", second: "Jo Bennett", round: 2 }),
    );
    await expect(apiCall).toHaveBeenCalledWith("POST", "/socials/{socialId}/sessions/{date}/draw/rounds/{round}/swaps", {
      params: { path: { socialId: CLUB_NIGHT_ID, date: "2026-11-26", round: 2 } },
      body: { first: 4, second: 1 },
    });
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
    await expect(redirect).not.toHaveBeenCalled();
  },
};

const changeRefused = (press: Press, script: ApiScript, notice: keyof typeof drawChangeNotices.words.refused): Story => ({
  beforeEach: () => scriptApi(script),
  play: async (context) => {
    const { canvas } = context;
    const names = (): string[] => [1, 2, 3, 4].map((round) => game(canvas, round));
    const before = names();
    await press(context);
    const landed = `${PAGE}?notice=draw-change.${notice}`;
    await waitFor(() => expect(getRouter().replace).toHaveBeenCalledWith(landed));
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
    await expect(redirect).not.toHaveBeenCalled();
    await waitFor(() => expect(canvas.getByRole("status")).toBeEmptyDOMElement());
    await waitFor(() => expect(names()).toEqual(before));
    await expect(drawChangeNotices.read(queryOf(landed))?.words).toEqual(drawChangeNotices.words.refused[notice]);
  },
});

export const SwapRefused = changeRefused(swapPatAndJo, { [SWAP]: { status: 409, body: { type: "session-ended" } } }, "session-ended");

export const SwapChanged = changeRefused(swapPatAndJo, { [SWAP]: { status: 404 } }, "changed");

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

export const GiveRefused = changeRefused(giveEllaNiasPlace, { [GIVE]: { status: 409, body: { type: "not-waiting" } } }, "not-waiting");
