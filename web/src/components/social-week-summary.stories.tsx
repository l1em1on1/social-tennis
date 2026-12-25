import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import { SocialWeekSummary } from "./social-week-summary";
import {
  CLUB_NIGHT_DRAW,
  CLUB_NIGHT_ID,
  EMPTY_PLACE_DRAW,
  EMPTY_PLACE_LIST,
  FRIDAY_ID,
  FRIDAY_WEEK,
  CLUB_NIGHT_COURTS,
  RIVER_DRAW,
  RIVER_LIST,
  weekOf,
} from "./social-story-data";

const meta = {
  title: "Socials/SocialWeekSummary",
  component: SocialWeekSummary,
  // Club Night's open week, drawn on its one court, as its managers run it.
  args: { socialId: CLUB_NIGHT_ID, week: weekOf({ canManage: true, draw: CLUB_NIGHT_DRAW }), ended: false },
} satisfies Meta<typeof SocialWeekSummary>;
export default meta;
type Story = StoryObj<typeof meta>;
type Canvas = Parameters<NonNullable<Story["play"]>>[0]["canvas"];

/** What the summary says, one for each pill. */
const pills = (canvas: Canvas): string[] =>
  within(canvas.getByRole("list", { name: "This week at a glance" }))
    .getAllByRole("listitem")
    .map((pill) => pill.textContent);

/**
 * The week on one line, what it means now, its note, and the pills; "Change ⋯" shows its settings and today's actions
 * under it, and hides them again. Cancelling is still behind a sheet.
 */
export const OpenAndDrawn: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expect(canvas.getByText("Open · Court 3 · Full redraw")).toBeVisible();
    await expect(canvas.getByText("It's taking replies until it starts. Sort the list, add to it or take anyone off below.")).toBeVisible();
    await expect(canvas.getByText("Just court 3 this week: the juniors have the rest.")).toBeVisible();
    await expect(pills(canvas)).toEqual(["Open", "1 court · 4 rounds", "4 in the draw", "2 waiting"]);

    const change = canvas.getByRole("button", { name: "Change" });
    await expect(change).toHaveAttribute("aria-expanded", "false");
    await expect(canvas.queryByRole("link", { name: "Change this week" })).toBeNull();
    await userEvent.click(change);
    await expect(change).toHaveAttribute("aria-expanded", "true");
    await expect(canvas.getByText("19:00–21:00, 4 rounds of 30 minutes")).toBeVisible();
    await expect(canvas.getByText("This week has changed some of the social's settings for itself.")).toBeVisible();
    await expect(canvas.getByRole("link", { name: "Change this week" })).toHaveAttribute(
      "href",
      `/manage/socials/${CLUB_NIGHT_ID}/weeks/2026-11-26/edit`,
    );
    await userEvent.click(canvas.getByRole("button", { name: "Cancel this week" }));
    const sheet = within(canvasElement.ownerDocument.body).getByRole("dialog", { name: "Cancel this week?" });
    await expect(within(sheet).getByRole("button", { name: "Cancel the week" })).toBeVisible();
  },
};

/** A week to come, not open yet, with no draw: open it early, under "Change ⋯"; its pills count who's in and waiting. */
export const NotOpenYet: Story = {
  args: { week: weekOf({ canManage: true, status: "Upcoming", note: null, changed: false }) },
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByText("Not open yet · Court 3 · Full redraw")).toBeVisible();
    await expect(pills(canvas)).toEqual(["Not open yet", "1 court · 4 rounds", "4 playing", "2 waiting"]);
    await userEvent.click(canvas.getByRole("button", { name: "Change" }));
    await expect(canvas.getByRole("button", { name: "Open it early" })).toBeVisible();
  },
};

/** After someone left with nobody waiting: the empty place is a dashed amber pill. Its courts under Change. */
export const AnEmptyPlace: Story = {
  args: {
    week: weekOf({
      canManage: true,
      courts: CLUB_NIGHT_COURTS,
      endTime: "20:00:00",
      list: EMPTY_PLACE_LIST,
      draw: EMPTY_PLACE_DRAW,
    }),
  },
  play: async ({ canvas, userEvent }) => {
    await expect(pills(canvas)).toEqual(["Open", "2 courts · 2 rounds", "7 in the draw", "1 empty", "0 waiting"]);
    await userEvent.click(canvas.getByRole("button", { name: "Change" }));
    await expect(canvas.getByText("Court 3 · Astro · Lights")).toBeVisible();
  },
};

/**
 * A week on courts closed that day, for its managers: a heads-up naming each and its days, and the week still plays
 * on them, with a way to pick others. Members aren't told.
 */
export const ClosedCourts: Story = {
  args: {
    week: weekOf({
      canManage: true,
      date: "2026-12-17",
      courts: CLUB_NIGHT_COURTS.map((court) => ({
        ...court,
        closure: court.number === 3 ? { firstDay: "2026-12-14", lastDay: "2026-12-20" } : { firstDay: "2026-12-01", lastDay: null },
      })),
    }),
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Heads-up: Court 3 is closed 14–20 December.")).toBeVisible();
    await expect(canvas.getByText("Heads-up: Court 4 is closed from 1 December.")).toBeVisible();
    await expect(canvas.getByText(/^This week still plays on them, unless you pick others\./)).toBeVisible();
    await expect(canvas.getByRole("link", { name: "Pick other courts" })).toHaveAttribute(
      "href",
      `/manage/socials/${CLUB_NIGHT_ID}/weeks/2026-12-17/edit`,
    );
    // Counted: the week plays on them.
    await expect(pills(canvas)[1]).toBe("2 courts · 4 rounds");
  },
};

/** A week that's off: bring it back; its pills count the list kept for it, since nobody plays. */
export const Cancelled: Story = {
  args: { week: weekOf({ canManage: true, status: "Cancelled", draw: CLUB_NIGHT_DRAW }) },
  play: async ({ canvas, userEvent }) => {
    await expect(pills(canvas)).toEqual(["Cancelled", "1 court · 4 rounds", "6 on the list"]);
    await userEvent.click(canvas.getByRole("button", { name: "Change" }));
    await expect(canvas.getByRole("button", { name: "Bring it back" })).toBeVisible();
    await expect(canvas.queryByRole("button", { name: "Cancel this week" })).toBeNull();
  },
};

/**
 * The river under way, for Nia who runs it: its settings stay, so "Details ⋯" shows them with nothing to change; the
 * line says names can still be swapped, and the list changed.
 */
export const UnderWay: Story = {
  args: {
    socialId: FRIDAY_ID,
    week: { ...FRIDAY_WEEK, canManage: true, date: "2026-11-20", status: "Started", list: RIVER_LIST, draw: RIVER_DRAW },
  },
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByText("Under way · Courts 1 and 2 · Up and down the river, by level")).toBeVisible();
    await expect(
      canvas.getByText("It's under way, so replies are closed. You can still swap names in the draw, and change the list below."),
    ).toBeVisible();
    await expect(canvas.queryByRole("button", { name: "Change" })).toBeNull();
    await userEvent.click(canvas.getByRole("button", { name: "Details" }));
    await expect(canvas.getByText("Kept")).toBeVisible();
    await expect(canvas.queryByRole("link")).toBeNull();
  },
};

/** A week of an ended Social: as it was, with nothing to change. */
export const SocialEnded: Story = {
  args: { ended: true },
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByText("The social has ended, so this week stays as it is.")).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Details" }));
    await expect(canvas.queryByRole("link")).toBeNull();
    await expect(canvas.getAllByRole("button")).toHaveLength(1);
  },
};
